import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    accountRepositoryMocks,
    sessionRepositoryMocks,
    sessionServiceMocks,
    emailOtpServiceMocks,
    accountServiceMocks,
    siweMocks,
    ACCOUNT_ID,
    SESSION_ID,
    WALLET,
} = vi.hoisted(() => ({
    accountRepositoryMocks: {
        findById: vi.fn(),
        markEmailVerified: vi.fn(),
    },
    sessionRepositoryMocks: {
        setTwoFactorNonce: vi.fn(),
        consumeTwoFactorNonce: vi.fn(),
    },
    sessionServiceMocks: {
        isStepUpFresh: vi.fn(() => false),
        markTwoFactorVerified: vi.fn(),
    },
    emailOtpServiceMocks: {
        sendCode: vi.fn(),
        verifyCode: vi.fn(),
    },
    accountServiceMocks: {
        getEnabledTwoFactorMethods: vi.fn(),
    },
    siweMocks: {
        verifySiweSignature: vi.fn(),
        generateSiweNonce: vi.fn(() => "nonce-1"),
    },
    ACCOUNT_ID: "00000000-0000-0000-0000-00000000acc1",
    SESSION_ID: "session-1",
    WALLET: "0x4444444444444444444444444444444444444444" as const,
}));

vi.mock("../../../src/domain/business-auth", () => ({
    BusinessAuthContext: {
        repositories: {
            account: accountRepositoryMocks,
            session: sessionRepositoryMocks,
        },
        services: {
            account: accountServiceMocks,
            session: sessionServiceMocks,
            emailOtp: emailOtpServiceMocks,
            totp: { setup: vi.fn(), activate: vi.fn(), verify: vi.fn() },
        },
    },
}));

vi.mock("../../../src/api/business/middleware/resolveBusinessAuth", () => ({
    resolveBusinessAuth: vi.fn(async () => ({
        accountId: ACCOUNT_ID,
        sessionId: SESSION_ID,
        wallet: null,
        authMethod: "shopify",
        twoFactorVerifiedAt: null,
        pending2fa: false,
    })),
}));

vi.mock("../../../src/utils/siwe", () => siweMocks);

import { twoFactorRoutes } from "../../../src/api/business/auth/twoFactor";
// Shared infra mocks (rate limiter no-op, log, …).
import "../../mock/common";

const SHOPIFY_ONLY_ACCOUNT = {
    id: ACCOUNT_ID,
    email: "staff@shop.com",
    emailVerifiedAt: null,
    passwordHash: null,
    shopifyUserId: "shopify-user-1",
    walletAddress: null,
};

function post(path: string, body: unknown): Request {
    return new Request(`http://localhost/2fa${path}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            origin: "https://business.frak.id",
            "x-business-auth": "opaque-session-token",
        },
        body: JSON.stringify(body),
    });
}

describe("2FA routes", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        accountRepositoryMocks.findById.mockResolvedValue(SHOPIFY_ONLY_ACCOUNT);
        accountServiceMocks.getEnabledTwoFactorMethods.mockResolvedValue([
            "email",
        ]);
        emailOtpServiceMocks.sendCode.mockResolvedValue({ status: "sent" });
        emailOtpServiceMocks.verifyCode.mockResolvedValue({
            status: "verified",
        });
    });

    describe("email verification of a Shopify-only account (no step-up)", () => {
        it("sends the email_verify code without asking for a step-up", async () => {
            const response = await twoFactorRoutes.handle(
                post("/setup", { method: "email" })
            );

            expect(response.status).toBe(200);
            expect(emailOtpServiceMocks.sendCode).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                email: "staff@shop.com",
                purpose: "email_verify",
            });
        });

        it("stamps email_verified_at once the code is confirmed", async () => {
            const response = await twoFactorRoutes.handle(
                post("/activate", { method: "email", proof: "123456" })
            );

            expect(response.status).toBe(200);
            expect(emailOtpServiceMocks.verifyCode).toHaveBeenCalledWith({
                accountId: ACCOUNT_ID,
                purpose: "email_verify",
                code: "123456",
            });
            expect(
                accountRepositoryMocks.markEmailVerified
            ).toHaveBeenCalledWith(ACCOUNT_ID);
        });

        it("still gates TOTP enrollment on a step-up", async () => {
            const response = await twoFactorRoutes.handle(
                post("/setup", { method: "totp" })
            );

            expect(response.status).toBe(401);
            expect(response.headers.get("x-frak-auth-error")).toBe(
                "step-up-required"
            );
        });
    });

    describe("POST /2fa/verify (siwe)", () => {
        const siweBody = {
            method: "siwe",
            proof: { message: "siwe-message", signature: "0x01" },
        };

        beforeEach(() => {
            accountRepositoryMocks.findById.mockResolvedValue({
                ...SHOPIFY_ONLY_ACCOUNT,
                walletAddress: WALLET,
            });
            siweMocks.verifySiweSignature.mockResolvedValue({
                valid: true,
                wallet: WALLET,
                nonce: "nonce-1",
            });
        });

        it("consumes the session nonce atomically before verifying", async () => {
            sessionRepositoryMocks.consumeTwoFactorNonce.mockResolvedValue(
                true
            );

            const response = await twoFactorRoutes.handle(
                post("/verify", siweBody)
            );

            expect(response.status).toBe(200);
            expect(
                sessionRepositoryMocks.consumeTwoFactorNonce
            ).toHaveBeenCalledWith(SESSION_ID, "nonce-1");
            expect(
                sessionServiceMocks.markTwoFactorVerified
            ).toHaveBeenCalledWith(SESSION_ID);
        });

        it("rejects a replayed signature whose nonce was already consumed", async () => {
            sessionRepositoryMocks.consumeTwoFactorNonce.mockResolvedValue(
                false
            );

            const response = await twoFactorRoutes.handle(
                post("/verify", siweBody)
            );

            expect(response.status).toBe(401);
            expect(await response.json()).toMatchObject({
                code: "INVALID_TWO_FACTOR_PROOF",
            });
            expect(
                sessionServiceMocks.markTwoFactorVerified
            ).not.toHaveBeenCalled();
        });
    });
});
