import { log } from "@backend-infrastructure";
import { constantTimeStringEqual, HttpError, sha256Hex } from "@backend-utils";
import {
    buildSecurityCodeEmail,
    resendClient,
} from "../../../infrastructure/integrations/email";
import type {
    BusinessEmailCodePurpose,
    BusinessEmailCodeSelect,
} from "../db/schema";
import type { BusinessEmailCodeRepository } from "../repositories/BusinessEmailCodeRepository";

export const EMAIL_OTP = {
    CODE_TTL_MS: 10 * 60_000,
    RESEND_DEBOUNCE_MS: 60_000,
    MAX_VERIFY_ATTEMPTS: 5,
    SEND_WINDOW_MS: 60 * 60_000,
    MAX_SENDS_PER_WINDOW: 5,
} as const;

type SendOtpResult =
    | { status: "sent" }
    | { status: "throttled"; retryAfterSec: number };

type VerifyOtpResult =
    | { status: "verified" }
    | { status: "invalid" }
    | { status: "expired" }
    | { status: "tooManyAttempts" };

const PURPOSE_INTENT: Record<
    BusinessEmailCodePurpose,
    | "sign in"
    | "confirm a sensitive action"
    | "verify your email"
    | "reset your password"
> = {
    second_factor: "confirm a sensitive action",
    email_verify: "verify your email",
    password_reset: "reset your password",
    email_link: "verify your email",
};

/**
 * Deep link that prefills the code on the dashboard. The code rides in the URL
 * fragment (never sent to the server). Only the purposes with a landing page
 * that consumes it get a link:
 *  - `email_verify` → the standalone verify-email page (works on any logged-in
 *    session, e.g. the add-email flow).
 *  - `second_factor` → the pending-login completion screen; only usable in the
 *    same browser (the pending session lives in that tab), falls back to manual
 *    entry otherwise.
 * `password_reset` has no link yet (its landing flow isn't built).
 */
function buildCodeLink(
    purpose: BusinessEmailCodePurpose,
    code: string
): string | undefined {
    const base = process.env.BUSINESS_URL;
    if (!base) return undefined;
    if (purpose === "email_verify") {
        return `${base}/verify-email#code=${code}`;
    }
    if (purpose === "second_factor") {
        return `${base}/login/2fa#code=${code}`;
    }
    return undefined;
}

/**
 * Email OTP challenges for business accounts — mirrors the identity domain's
 * `EmailVerificationService` hardening (attempts cap, resend debounce, TTL)
 * with the code additionally hashed at rest, and sent from the dedicated
 * security address.
 */
export class EmailOtpService {
    constructor(
        private readonly emailCodeRepository: BusinessEmailCodeRepository
    ) {}

    /**
     * `boundEmail` folds the target address into the hash, so a code mailed
     * to one address can never be redeemed for another.
     */
    private hashCode(code: string, boundEmail?: string): string {
        // Codes are always `[0-9]{6}` — no case to fold, so `.trim()` alone.
        const trimmed = code.trim();
        return sha256Hex(boundEmail ? `${boundEmail}:${trimmed}` : trimmed);
    }

    private generateCode(): string {
        // 6-digit numeric code, CSPRNG, no modulo bias concern at this size
        // (2^32 % 10^6 bias is < 0.0001% — irrelevant for a 5-attempt cap).
        const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
        return value.toString().padStart(6, "0");
    }

    async sendCode(params: {
        accountId: string;
        email: string;
        purpose: BusinessEmailCodePurpose;
        boundEmail?: string;
    }): Promise<SendOtpResult> {
        const now = Date.now();
        const existing = await this.emailCodeRepository.find(
            params.accountId,
            params.purpose
        );
        const retryAfterSec = sendRetryAfterSec(existing, now);
        if (retryAfterSec !== null) {
            return { status: "throttled", retryAfterSec };
        }

        const code = this.generateCode();
        const codeHash = this.hashCode(code, params.boundEmail);
        const expiresAt = new Date(now + EMAIL_OTP.CODE_TTL_MS);
        const sentAt = new Date(now);
        const claimed = await this.emailCodeRepository.claimSendSlot({
            accountId: params.accountId,
            purpose: params.purpose,
            codeHash,
            expiresAt,
            sentAt,
            lastSentBefore: new Date(now - EMAIL_OTP.RESEND_DEBOUNCE_MS),
            windowStartedBefore: new Date(now - EMAIL_OTP.SEND_WINDOW_MS),
            maxSendsPerWindow: EMAIL_OTP.MAX_SENDS_PER_WINDOW,
        });
        if (!claimed) {
            // A concurrent send won the slot: its row carries the real wait.
            const winner = await this.emailCodeRepository.find(
                params.accountId,
                params.purpose
            );
            return {
                status: "throttled",
                retryAfterSec:
                    sendRetryAfterSec(winner, Date.now()) ??
                    Math.ceil(EMAIL_OTP.RESEND_DEBOUNCE_MS / 1000),
            };
        }

        const { subject, html } = buildSecurityCodeEmail({
            code,
            intent: PURPOSE_INTENT[params.purpose],
            link: buildCodeLink(params.purpose, code),
        });

        try {
            await resendClient.send({
                to: params.email,
                subject,
                html,
            });
        } catch (err) {
            log.error(
                { accountId: params.accountId, err },
                "Failed to send business auth OTP"
            );
            // A failed send must not throttle the user's immediate retry.
            await this.emailCodeRepository.releaseSendSlot({
                accountId: params.accountId,
                purpose: params.purpose,
                codeHash,
                sentAt,
                previousSentAt: existing?.lastSentAt ?? new Date(0),
            });
            throw new HttpError({
                status: 502,
                code: "EMAIL_SEND_FAILED",
                message: "Could not send the security code email",
            });
        }

        await this.emailCodeRepository.storeCode({
            accountId: params.accountId,
            purpose: params.purpose,
            codeHash,
            expiresAt,
        });

        log.info(
            { accountId: params.accountId, purpose: params.purpose },
            "Business auth OTP sent"
        );
        return { status: "sent" };
    }

    async verifyCode(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        code: string;
        boundEmail?: string;
    }): Promise<VerifyOtpResult> {
        const reserved = await this.emailCodeRepository.reserveAttempt({
            accountId: params.accountId,
            purpose: params.purpose,
            now: new Date(),
            maxAttempts: EMAIL_OTP.MAX_VERIFY_ATTEMPTS,
        });
        if (!reserved) {
            return this.explainUnreservedAttempt(params);
        }

        const codeHash = this.hashCode(params.code, params.boundEmail);
        if (!constantTimeStringEqual(reserved.codeHash, codeHash)) {
            return { status: "invalid" };
        }

        const consumed = await this.emailCodeRepository.consume({
            accountId: params.accountId,
            purpose: params.purpose,
            codeHash,
        });
        return consumed ? { status: "verified" } : { status: "expired" };
    }

    private async explainUnreservedAttempt(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
    }): Promise<VerifyOtpResult> {
        const row = await this.emailCodeRepository.find(
            params.accountId,
            params.purpose
        );
        if (!row || row.consumedAt || row.expiresAt.getTime() <= Date.now()) {
            return { status: "expired" };
        }
        return { status: "tooManyAttempts" };
    }
}

/**
 * Seconds until `row` frees a send slot — the longer of the resend debounce
 * and the hourly cap — or `null` when a send may proceed. `claimSendSlot`
 * re-checks both atomically; this only shapes the throttled response.
 */
function sendRetryAfterSec(
    row: BusinessEmailCodeSelect | null,
    now: number
): number | null {
    if (!row) return null;
    const debounceWaitMs =
        EMAIL_OTP.RESEND_DEBOUNCE_MS - (now - row.lastSentAt.getTime());
    const windowWaitMs =
        row.sendCount >= EMAIL_OTP.MAX_SENDS_PER_WINDOW
            ? EMAIL_OTP.SEND_WINDOW_MS -
              (now - row.sendWindowStartedAt.getTime())
            : 0;
    const waitMs = Math.max(debounceWaitMs, windowWaitMs);
    return waitMs > 0 ? Math.ceil(waitMs / 1000) : null;
}
