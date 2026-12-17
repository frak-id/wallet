import { beforeEach, describe, expect, it, vi } from "vitest";

// `Bun.password` is unavailable in the Node test environment — same stand-in
// as passwordReset.test.ts, installed before the routes import the service.
const globalWithBun = globalThis as unknown as {
    Bun?: Record<string, unknown>;
};
globalWithBun.Bun = {
    ...globalWithBun.Bun,
    password: {
        hash: async (password: string) => `hashed:${password}`,
        verify: async (password: string, hash: string) =>
            hash === `hashed:${password}`,
    },
};

const { accountRepositoryMocks, emailOtpServiceMocks } = vi.hoisted(() => ({
    accountRepositoryMocks: {
        findById: vi.fn(),
        findByEmail: vi.fn(),
        setVerifiedEmail: vi.fn(),
        markEmailVerified: vi.fn(),
        setPasswordHash: vi.fn(),
    },
    emailOtpServiceMocks: {
        sendCode: vi.fn(),
        verifyCode: vi.fn(),
    },
}));

const ACCOUNT_ID = "00000000-0000-0000-0000-00000000acc1";

vi.mock("../../../src/domain/business-auth", async () => {
    const { PasswordService } = await import(
        "../../../src/domain/business-auth/services/PasswordService"
    );
    return {
        BusinessAuthContext: {
            repositories: { account: accountRepositoryMocks },
            services: {
                password: new PasswordService(),
                emailOtp: emailOtpServiceMocks,
            },
        },
    };
});

vi.mock("../../../src/api/business/auth/common", () => ({
    requireDbSession: vi.fn(async () => ({
        accountId: ACCOUNT_ID,
        sessionId: "session-1",
        twoFactorVerifiedAt: new Date(),
    })),
    assertStepUpFresh: vi.fn(async () => undefined),
    verifySiweProof: vi.fn(),
}));

import { linkRoutes } from "../../../src/api/business/auth/link";
import { HttpError } from "../../../src/utils/httpError";
// Shared infra mocks (rate limiter no-op, log, …).
import "../../mock/common";
import { rateLimitStoreMocks } from "../../mock/common";

const WALLET_ACCOUNT = {
    id: ACCOUNT_ID,
    email: null,
    emailVerifiedAt: null,
    passwordHash: null,
    walletAddress: "0x4444444444444444444444444444444444444444",
};

function post(path: string, body: unknown): Request {
    return new Request(`http://localhost/link${path}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-business-auth": "session-token",
        },
        body: JSON.stringify(body),
    });
}

describe("Password linking routes", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        rateLimitStoreMocks.consume.mockReturnValue(true);
        rateLimitStoreMocks.getRemaining.mockReturnValue(1);
        accountRepositoryMocks.findById.mockResolvedValue(WALLET_ACCOUNT);
        emailOtpServiceMocks.sendCode.mockResolvedValue({ status: "sent" });
        emailOtpServiceMocks.verifyCode.mockResolvedValue({
            status: "verified",
        });
    });

    describe("POST /link/password/request", () => {
        it("mails a code bound to the normalized target address", async () => {
            const response = await linkRoutes.handle(
                post("/password/request", { email: "New@Acme.com" })
            );

            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({ codeRequired: true });
            expect(emailOtpServiceMocks.sendCode).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                email: "new@acme.com",
                purpose: "email_link",
                boundEmail: "new@acme.com",
            });
        });

        it("never looks up who owns the address (no existence oracle)", async () => {
            await linkRoutes.handle(
                post("/password/request", { email: "taken@acme.com" })
            );

            expect(accountRepositoryMocks.findByEmail).not.toHaveBeenCalled();
        });

        it("skips the code when the account already holds that email verified", async () => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...WALLET_ACCOUNT,
                email: "me@acme.com",
                emailVerifiedAt: new Date(),
            });

            const response = await linkRoutes.handle(
                post("/password/request", { email: "me@acme.com" })
            );

            expect(await response.json()).toEqual({ codeRequired: false });
            expect(emailOtpServiceMocks.sendCode).not.toHaveBeenCalled();
        });

        it("counts a mailed code against the target address", async () => {
            const response = await linkRoutes.handle(
                post("/password/request", { email: "Victim@acme.com" })
            );

            expect(response.status).toBe(200);
            expect(rateLimitStoreMocks.consume).toHaveBeenCalledWith(
                "email:victim@acme.com",
                expect.anything()
            );
        });

        it("refuses without sending or counting once the target budget is spent", async () => {
            rateLimitStoreMocks.getRemaining.mockReturnValue(0);

            const response = await linkRoutes.handle(
                post("/password/request", { email: "victim@acme.com" })
            );

            expect(response.status).toBe(429);
            expect(await response.json()).toMatchObject({
                code: "OTP_THROTTLED",
            });
            expect(rateLimitStoreMocks.getRemaining).toHaveBeenCalledWith(
                "email:victim@acme.com",
                expect.anything()
            );
            expect(emailOtpServiceMocks.sendCode).not.toHaveBeenCalled();
            expect(rateLimitStoreMocks.consume).not.toHaveBeenCalled();
        });

        it("does not consume the target budget when the send is throttled", async () => {
            emailOtpServiceMocks.sendCode.mockResolvedValue({
                status: "throttled",
                retryAfterSec: 42,
            });

            const response = await linkRoutes.handle(
                post("/password/request", { email: "victim@acme.com" })
            );

            expect(response.status).toBe(429);
            expect(rateLimitStoreMocks.consume).not.toHaveBeenCalled();
        });

        it("does not consume the target budget when the send fails", async () => {
            emailOtpServiceMocks.sendCode.mockRejectedValue(
                HttpError.badGateway("EMAIL_SEND_FAILED", "mail down")
            );

            const response = await linkRoutes.handle(
                post("/password/request", { email: "victim@acme.com" })
            );

            expect(response.status).toBe(502);
            expect(rateLimitStoreMocks.consume).not.toHaveBeenCalled();
        });

        it("rejects an address other than the account's existing email", async () => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...WALLET_ACCOUNT,
                email: "me@acme.com",
            });

            const response = await linkRoutes.handle(
                post("/password/request", { email: "other@acme.com" })
            );

            expect(response.status).toBe(400);
            expect(await response.json()).toMatchObject({
                code: "EMAIL_MISMATCH",
            });
            expect(emailOtpServiceMocks.sendCode).not.toHaveBeenCalled();
        });
    });

    describe("POST /link/password", () => {
        const body = {
            email: "new@acme.com",
            password: "brand-new-password",
            code: "123456",
        };

        it("attaches the proven email as verified, then sets the password", async () => {
            const response = await linkRoutes.handle(post("/password", body));

            expect(response.status).toBe(200);
            expect(emailOtpServiceMocks.verifyCode).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "email_link",
                code: "123456",
                boundEmail: "new@acme.com",
            });
            expect(
                accountRepositoryMocks.setVerifiedEmail
            ).toHaveBeenCalledWith(ACCOUNT_ID, "new@acme.com");
            expect(accountRepositoryMocks.setPasswordHash).toHaveBeenCalledWith(
                {
                    accountId: ACCOUNT_ID,
                    passwordHash: "hashed:brand-new-password",
                }
            );
        });

        it("refuses to attach an email without a code", async () => {
            const response = await linkRoutes.handle(
                post("/password", { ...body, code: undefined })
            );

            expect(response.status).toBe(400);
            expect(await response.json()).toMatchObject({
                code: "INVALID_CODE",
            });
            expect(
                accountRepositoryMocks.setVerifiedEmail
            ).not.toHaveBeenCalled();
            expect(
                accountRepositoryMocks.setPasswordHash
            ).not.toHaveBeenCalled();
        });

        it("refuses a wrong or replayed code", async () => {
            emailOtpServiceMocks.verifyCode.mockResolvedValue({
                status: "invalid",
            });

            const response = await linkRoutes.handle(post("/password", body));

            expect(response.status).toBe(400);
            expect(
                accountRepositoryMocks.setVerifiedEmail
            ).not.toHaveBeenCalled();
            expect(
                accountRepositoryMocks.setPasswordHash
            ).not.toHaveBeenCalled();
        });

        it("reveals a taken address only after the code is proven", async () => {
            accountRepositoryMocks.setVerifiedEmail.mockRejectedValue(
                Object.assign(new Error("duplicate key"), { code: "23505" })
            );

            const response = await linkRoutes.handle(post("/password", body));

            expect(response.status).toBe(409);
            expect(await response.json()).toMatchObject({
                code: "EMAIL_TAKEN",
            });
            expect(
                accountRepositoryMocks.setPasswordHash
            ).not.toHaveBeenCalled();
        });

        it("verifies an unverified email the account already holds", async () => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...WALLET_ACCOUNT,
                email: "new@acme.com",
            });

            const response = await linkRoutes.handle(post("/password", body));

            expect(response.status).toBe(200);
            expect(
                accountRepositoryMocks.markEmailVerified
            ).toHaveBeenCalledWith(ACCOUNT_ID);
            expect(
                accountRepositoryMocks.setVerifiedEmail
            ).not.toHaveBeenCalled();
        });

        it("needs no code for the account's own verified email", async () => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...WALLET_ACCOUNT,
                email: "new@acme.com",
                emailVerifiedAt: new Date(),
            });

            const response = await linkRoutes.handle(
                post("/password", { ...body, code: undefined })
            );

            expect(response.status).toBe(200);
            expect(emailOtpServiceMocks.verifyCode).not.toHaveBeenCalled();
            expect(accountRepositoryMocks.setPasswordHash).toHaveBeenCalled();
        });

        it("refuses an account that already has a password", async () => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...WALLET_ACCOUNT,
                passwordHash: "hashed:old",
            });

            const response = await linkRoutes.handle(post("/password", body));

            expect(response.status).toBe(409);
            expect(await response.json()).toMatchObject({
                code: "PASSWORD_EXISTS",
            });
            expect(emailOtpServiceMocks.verifyCode).not.toHaveBeenCalled();
        });
    });
});
