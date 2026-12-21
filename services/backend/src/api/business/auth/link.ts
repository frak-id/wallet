import {
    createRateLimitStore,
    rateLimitMiddleware,
} from "@backend-infrastructure";
import { HttpError, isUniqueViolation, t } from "@backend-utils";
import { Elysia, status } from "elysia";
import {
    type BusinessAccountSelect,
    BusinessAuthContext,
} from "../../../domain/business-auth";
import { StepUpRequired401 } from "../middleware/session";
import { assertStepUpFresh, requireDbSession, verifySiweProof } from "./common";

// Per target address, on top of the per-account OTP cap: anyone can mint a
// SIWE account, so the account cap alone does not stop mail-bombing a victim.
const EMAIL_LINK_TARGET_LIMIT = { windowMs: 60 * 60_000, maxRequests: 5 };
const emailLinkTargetStore = createRateLimitStore();

type PasswordLinkTarget = {
    account: BusinessAccountSelect;
    normalizedEmail: string;
    /** The account already holds this exact address, verified. */
    emailProven: boolean;
};

/** Preconditions shared by both `link/password` steps. */
async function resolvePasswordLinkTarget(
    accountId: string,
    email: string
): Promise<PasswordLinkTarget> {
    const account =
        await BusinessAuthContext.repositories.account.findById(accountId);
    if (!account) {
        throw HttpError.notFound("NO_ACCOUNT", "Account not found");
    }
    if (account.passwordHash) {
        throw HttpError.conflict(
            "PASSWORD_EXISTS",
            "This account already has a password"
        );
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (account.email && account.email !== normalizedEmail) {
        throw HttpError.badRequest(
            "EMAIL_MISMATCH",
            "Email does not match the account email"
        );
    }
    return {
        account,
        normalizedEmail,
        emailProven:
            account.email === normalizedEmail && !!account.emailVerifiedAt,
    };
}

/** Persist an address whose `email_link` code was just verified. */
async function attachProvenEmail(target: PasswordLinkTarget): Promise<void> {
    const accounts = BusinessAuthContext.repositories.account;
    if (target.account.email) {
        await accounts.markEmailVerified(target.account.id);
        return;
    }
    try {
        await accounts.setVerifiedEmail(
            target.account.id,
            target.normalizedEmail
        );
    } catch (error) {
        // The partial unique index on `email` is the only arbiter of a taken
        // address — revealed only to a caller who proved the mailbox.
        if (isUniqueViolation(error)) {
            throw HttpError.conflict(
                "EMAIL_TAKEN",
                "This email is already used by another account"
            );
        }
        throw error;
    }
}

/**
 * Credential linking — sensitive: requires a fresh step-up (§4.8).
 */
export const linkRoutes = new Elysia({ prefix: "/link" })
    .use(
        rateLimitMiddleware({
            bucket: "business-auth-link",
            windowMs: 60_000,
            maxRequests: 10,
        })
    )
    .post(
        "/wallet",
        async ({ body: { message, signature }, headers, request }) => {
            const auth = await requireDbSession(headers);
            await assertStepUpFresh(auth);

            const proof = await verifySiweProof({
                message,
                signature,
                origin: request.headers.get("origin") ?? "",
                requireFreshness: true,
            });
            if ("error" in proof) {
                return status(400, proof.error);
            }

            const result =
                await BusinessAuthContext.services.account.linkWallet({
                    accountId: auth.accountId,
                    wallet: proof.address,
                });
            if (result.status === "walletTaken") {
                throw HttpError.conflict(
                    "WALLET_TAKEN",
                    "This wallet is already linked to another account"
                );
            }

            return { linked: true as const, wallet: proof.address };
        },
        {
            body: t.Object({
                message: t.String(),
                signature: t.Hex(),
            }),
            response: {
                200: t.Object({
                    linked: t.Literal(true),
                    wallet: t.Address(),
                }),
                400: t.String(),
                401: StepUpRequired401,
                409: t.ErrorResponse,
            },
        }
    )
    .post(
        "/password/request",
        async ({ body: { email }, headers }) => {
            const auth = await requireDbSession(headers);
            await assertStepUpFresh(auth);

            const target = await resolvePasswordLinkTarget(
                auth.accountId,
                email
            );
            if (target.emailProven) {
                return { codeRequired: false };
            }

            // Sent whether or not another account holds the address: the
            // conflict only surfaces at confirm time, behind the code.
            const targetKey = `email:${target.normalizedEmail}`;
            // Only a code actually mailed counts, so throttled or failed sends
            // cannot lock the address out.
            if (
                emailLinkTargetStore.getRemaining(
                    targetKey,
                    EMAIL_LINK_TARGET_LIMIT
                ) <= 0
            ) {
                const retryAfterSec = emailLinkTargetStore.retryAfterSec(
                    targetKey,
                    EMAIL_LINK_TARGET_LIMIT
                );
                throw HttpError.tooManyRequests(
                    "OTP_THROTTLED",
                    `Retry in ${retryAfterSec}s`
                );
            }
            const result = await BusinessAuthContext.services.emailOtp.sendCode(
                {
                    accountId: auth.accountId,
                    email: target.normalizedEmail,
                    purpose: "email_link",
                    boundEmail: target.normalizedEmail,
                }
            );
            if (result.status === "throttled") {
                throw HttpError.tooManyRequests(
                    "OTP_THROTTLED",
                    `Retry in ${result.retryAfterSec}s`
                );
            }
            emailLinkTargetStore.consume(targetKey, EMAIL_LINK_TARGET_LIMIT);
            return { codeRequired: true };
        },
        {
            body: t.Object({ email: t.String({ format: "email" }) }),
            response: {
                200: t.Object({ codeRequired: t.Boolean() }),
                400: t.ErrorResponse,
                401: StepUpRequired401,
                404: t.ErrorResponse,
                409: t.ErrorResponse,
                429: t.ErrorResponse,
            },
        }
    )
    .post(
        "/password",
        async ({ body: { email, password, code }, headers }) => {
            const auth = await requireDbSession(headers);
            await assertStepUpFresh(auth);

            BusinessAuthContext.services.password.assertValid(password);

            const target = await resolvePasswordLinkTarget(
                auth.accountId,
                email
            );
            if (!target.emailProven) {
                const result = code
                    ? await BusinessAuthContext.services.emailOtp.verifyCode({
                          accountId: auth.accountId,
                          purpose: "email_link",
                          code,
                          boundEmail: target.normalizedEmail,
                      })
                    : null;
                if (result?.status !== "verified") {
                    throw HttpError.badRequest(
                        "INVALID_CODE",
                        "Invalid or expired code"
                    );
                }
                await attachProvenEmail(target);
            }

            const passwordHash =
                await BusinessAuthContext.services.password.hash(password);
            await BusinessAuthContext.repositories.account.setPasswordHash({
                accountId: auth.accountId,
                passwordHash,
            });

            return { linked: true as const };
        },
        {
            body: t.Object({
                email: t.String({ format: "email" }),
                password: t.String(),
                code: t.Optional(t.String()),
            }),
            response: {
                200: t.Object({ linked: t.Literal(true) }),
                400: t.ErrorResponse,
                401: StepUpRequired401,
                404: t.ErrorResponse,
                409: t.ErrorResponse,
            },
        }
    );
