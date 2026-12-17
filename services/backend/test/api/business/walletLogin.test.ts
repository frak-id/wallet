import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    accountRepositoryMocks,
    accountServiceMocks,
    sessionServiceMocks,
    WALLET,
} = vi.hoisted(() => ({
    accountRepositoryMocks: { findByWallet: vi.fn() },
    accountServiceMocks: { upsertWalletAccount: vi.fn() },
    sessionServiceMocks: { create: vi.fn() },
    WALLET: "0x4444444444444444444444444444444444444444" as const,
}));

vi.mock("../../../src/domain/business-auth", () => ({
    isCredentialLessAccount: vi.fn(),
    BusinessAuthContext: {
        repositories: { account: accountRepositoryMocks },
        services: {
            account: accountServiceMocks,
            session: sessionServiceMocks,
        },
    },
}));

vi.mock("../../../src/api/business/auth/common", () => ({
    resolveClientIp: vi.fn(() => "203.0.113.9"),
    verifySiweProof: vi.fn(async () => ({
        address: WALLET,
        nonce: "nonce",
    })),
}));

import { loginRoutes } from "../../../src/api/business/auth/login";
// Shared infra mocks (rate limiter no-op, log, …).
import "../../mock/common";
import { rateLimitStoreMocks } from "../../mock/common";

const ACCOUNT = { id: "00000000-0000-0000-0000-00000000acc1" };

function login(): Promise<Response> {
    return loginRoutes.handle(
        new Request("http://localhost/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: "siwe", signature: "0x01" }),
        })
    );
}

describe("POST /login new-account cap", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        rateLimitStoreMocks.consume.mockReturnValue(true);
        accountServiceMocks.upsertWalletAccount.mockResolvedValue(ACCOUNT);
        sessionServiceMocks.create.mockResolvedValue({
            token: "session-token",
            session: { expiresAt: new Date(Date.now() + 60_000) },
        });
    });

    it("never counts a returning wallet against the cap", async () => {
        accountRepositoryMocks.findByWallet.mockResolvedValue(ACCOUNT);
        rateLimitStoreMocks.consume.mockReturnValue(false);

        const response = await login();

        expect(response.status).toBe(200);
        expect(rateLimitStoreMocks.consume).not.toHaveBeenCalled();
        expect(accountServiceMocks.upsertWalletAccount).not.toHaveBeenCalled();
    });

    it("creates a new wallet account while the IP is under the cap", async () => {
        accountRepositoryMocks.findByWallet.mockResolvedValue(null);

        const response = await login();

        expect(response.status).toBe(200);
        expect(rateLimitStoreMocks.consume).toHaveBeenCalledWith(
            "ip:203.0.113.9",
            expect.objectContaining({ windowMs: 60 * 60_000 })
        );
        expect(accountServiceMocks.upsertWalletAccount).toHaveBeenCalledWith(
            WALLET
        );
    });

    it("refuses a new wallet account once the IP hit the cap", async () => {
        accountRepositoryMocks.findByWallet.mockResolvedValue(null);
        rateLimitStoreMocks.consume.mockReturnValue(false);

        const response = await login();

        expect(response.status).toBe(429);
        expect(accountServiceMocks.upsertWalletAccount).not.toHaveBeenCalled();
        expect(sessionServiceMocks.create).not.toHaveBeenCalled();
    });
});
