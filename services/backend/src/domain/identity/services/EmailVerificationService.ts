import { db, log } from "@backend-infrastructure";
import { generateCode, HttpError } from "@backend-utils";
import { EMAIL_VERIFICATION } from "@frak-labs/app-essentials/constants/emailVerification";
import {
    buildVerificationEmail,
    resendClient,
} from "../../../infrastructure/integrations/email";
import type { EmailVerificationCodeSelect } from "../db/schema";
import type { EmailVerificationRepository } from "../repositories/EmailVerificationRepository";
import type { IdentityRepository } from "../repositories/IdentityRepository";

export type SendCodeResult =
    | { status: "sent" }
    | { status: "throttled"; retryAfterSec: number };

export type VerifyCodeResult =
    | { status: "verified"; email: string; verifiedAt: string }
    | { status: "alreadyVerified"; email: string }
    // The address was claimed by another identity group between send and
    // verify — the route enriches this into the merge-capable conflict payload.
    | { status: "conflict"; email: string }
    | { status: "invalid" }
    | { status: "expired" }
    | { status: "tooManyAttempts" };

export type EmailStatus = {
    email: string | null;
    verifiedAt: Date | null;
    pendingEmail: string | null;
};

export class EmailVerificationService {
    constructor(
        private readonly emailVerificationRepository: EmailVerificationRepository,
        private readonly identityRepository: IdentityRepository
    ) {}

    /**
     * Resolve a group's email status for the wallet UI: the current address +
     * its verification stamp, plus any rotation address currently in flight.
     * The pending address lives only on the active challenge row (a rotation
     * target is never an identity node until its code is entered), so it is
     * sourced here rather than from the identity graph.
     */
    async getEmailStatus(groupId: string): Promise<EmailStatus> {
        const current = await this.identityRepository.findLinkedEmail(groupId);
        const challenge =
            await this.emailVerificationRepository.findByGroup(groupId);

        const isActiveChallenge =
            !!challenge &&
            !challenge.consumedAt &&
            challenge.expiresAt.getTime() > Date.now();
        const pendingEmail =
            isActiveChallenge && challenge.email !== current?.email
                ? challenge.email
                : null;

        return {
            email: current?.email ?? null,
            verifiedAt: current?.verifiedAt ?? null,
            pendingEmail,
        };
    }

    async sendCode({
        groupId,
        email,
    }: {
        groupId: string;
        email?: string;
    }): Promise<SendCodeResult> {
        // Debounce first — before any side effect — so a throttled resend never
        // touches the identity graph or the challenge row.
        const existing =
            await this.emailVerificationRepository.findByGroup(groupId);
        if (existing) {
            const elapsedMs = Date.now() - existing.lastSentAt.getTime();
            if (elapsedMs < EMAIL_VERIFICATION.RESEND_DEBOUNCE_MS) {
                return {
                    status: "throttled",
                    retryAfterSec: Math.ceil(
                        (EMAIL_VERIFICATION.RESEND_DEBOUNCE_MS - elapsedMs) /
                            1000
                    ),
                };
            }
        }

        const target = await this.resolveTarget({ groupId, email, existing });
        const code = generateCode();
        const now = Date.now();
        const sentAt = new Date(now);
        const expiresAt = new Date(now + EMAIL_VERIFICATION.CODE_TTL_MS);
        const claimed = await this.emailVerificationRepository.claimSendSlot({
            groupId,
            email: target,
            code,
            expiresAt,
            sentAt,
            lastSentBefore: new Date(
                now - EMAIL_VERIFICATION.RESEND_DEBOUNCE_MS
            ),
        });
        if (!claimed) {
            return {
                status: "throttled",
                retryAfterSec: Math.ceil(
                    EMAIL_VERIFICATION.RESEND_DEBOUNCE_MS / 1000
                ),
            };
        }

        const link = `${process.env.FRAK_WALLET_URL}/profile/verify-email#code=${code}`;
        const { subject, html } = buildVerificationEmail({ code, link });
        try {
            await resendClient.send({ to: target, subject, html });
        } catch (err) {
            log.error(
                { groupId, err },
                "Failed to send email verification code"
            );
            // A failed send must not throttle the user's immediate retry.
            await this.emailVerificationRepository.releaseSendSlot({
                groupId,
                code,
                sentAt,
                previousSentAt: existing?.lastSentAt ?? new Date(0),
            });
            throw new HttpError({
                status: 502,
                code: "EMAIL_SEND_FAILED",
                message: "Could not send the verification email",
            });
        }

        await this.emailVerificationRepository.storeCode({
            groupId,
            email: target,
            code,
            expiresAt,
        });

        log.info({ groupId }, "Email verification code sent");
        return { status: "sent" };
    }

    async verifyCode({
        groupId,
        code,
    }: {
        groupId: string;
        code: string;
    }): Promise<VerifyCodeResult> {
        const reserved = await this.emailVerificationRepository.reserveAttempt({
            groupId,
            now: new Date(),
            maxAttempts: EMAIL_VERIFICATION.MAX_VERIFY_ATTEMPTS,
        });
        if (!reserved) {
            return this.explainUnverifiable(groupId);
        }
        const normalizedCode = code.trim().toUpperCase();
        if (reserved.code !== normalizedCode) {
            return { status: "invalid" };
        }

        // Lock the challenge, attach the email, retire any previous one and
        // consume — atomically: a partial commit could leave the code
        // replayable or strand the group with two active emails.
        const verifiedAt = new Date();
        const outcome = await db.transaction(async (tx) => {
            const locked =
                await this.emailVerificationRepository.lockUnconsumed(
                    { groupId, code: normalizedCode },
                    tx
                );
            if (!locked) return { kind: "lost" as const };
            // Address owned by another group (race between send and verify):
            // `confirmEmail` wrote nothing, so this commits as a no-op and we
            // surface a conflict rather than a phantom "verified".
            const attached = await this.identityRepository.confirmEmail(
                groupId,
                locked.email,
                tx
            );
            if (!attached) {
                return { kind: "conflict" as const, email: locked.email };
            }
            await this.emailVerificationRepository.consume(groupId, tx);
            return { kind: "verified" as const, email: locked.email };
        });

        if (outcome.kind === "lost") {
            return this.explainLostLock(groupId);
        }
        if (outcome.kind === "conflict") {
            log.warn(
                { groupId },
                "Email verification lost the attach race (owned by another group)"
            );
            return { status: "conflict", email: outcome.email };
        }

        log.info({ groupId }, "Email verified");
        return {
            status: "verified",
            email: outcome.email,
            verifiedAt: verifiedAt.toISOString(),
        };
    }

    /** A concurrent verify consumed the code, or a resend replaced it. */
    private async explainLostLock(groupId: string): Promise<VerifyCodeResult> {
        const row = await this.emailVerificationRepository.findByGroup(groupId);
        if (row?.consumedAt) {
            return { status: "alreadyVerified", email: row.email };
        }
        return { status: "invalid" };
    }

    /** Why a code can't be checked: consumed beats expired beats exhausted. */
    private async explainUnverifiable(
        groupId: string
    ): Promise<VerifyCodeResult> {
        const row = await this.emailVerificationRepository.findByGroup(groupId);
        if (!row) {
            return { status: "expired" };
        }
        if (row.consumedAt) {
            return { status: "alreadyVerified", email: row.email };
        }
        if (row.expiresAt.getTime() <= Date.now()) {
            return { status: "expired" };
        }
        return { status: "tooManyAttempts" };
    }

    private async resolveTarget({
        groupId,
        email,
        existing,
    }: {
        groupId: string;
        email?: string;
        existing: EmailVerificationCodeSelect | null;
    }): Promise<string> {
        // Rotation: a new address is only proven once the code is entered, so
        // it is NOT attached as an identity node here — it lives on the
        // challenge row until `verifyCode` attaches it. Keeps unverified
        // addresses out of the identity graph (no squatting, no orphan nodes).
        if (email) {
            return email.trim().toLowerCase();
        }

        // Resend with no explicit address: prefer an in-flight challenge's
        // target (a rotation whose code hasn't been entered yet lives only on
        // the challenge row), otherwise fall back to the group's current email.
        if (
            existing &&
            !existing.consumedAt &&
            existing.expiresAt.getTime() > Date.now()
        ) {
            return existing.email;
        }

        const current = await this.identityRepository.findLinkedEmail(groupId);
        if (!current) {
            throw HttpError.notFound("NO_EMAIL", "No email to verify");
        }
        return current.email;
    }
}
