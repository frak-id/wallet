import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    createAuthenticator: vi.fn(),
    getWalletAddress: vi.fn(),
    sessionForVerifiedCredential: vi.fn(),
    linkWalletToFingerprint: vi.fn(),
}));

vi.mock("@simplewebauthn/server", () => ({
    verifyRegistrationResponse: vi.fn(),
}));
vi.mock("@backend-infrastructure", () => ({
    log: { error: vi.fn(), warn: vi.fn() },
}));
vi.mock("../../../../domain/auth", async () => {
    const { t } = await import("elysia");
    return {
        WalletAuthResponseDto: t.Any(),
        AuthContext: {
            services: {
                webAuthN: {
                    parseCompressedResponse: vi.fn(),
                    getWalletAddress: mocks.getWalletAddress,
                },
            },
            repositories: {
                authenticator: {
                    createAuthenticator: mocks.createAuthenticator,
                },
            },
        },
    };
});
vi.mock("../../../../orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: {
            walletSession: {
                sessionForVerifiedCredential:
                    mocks.sessionForVerifiedCredential,
            },
            identity: {
                linkWalletToFingerprint: mocks.linkWalletToFingerprint,
            },
        },
    },
}));

import { registerRoutes } from "./register";

const WALLET = "0x1111111111111111111111111111111111111111";
const CREDENTIAL_ID = "cred-abc";

function register(extra: Record<string, unknown> = {}) {
    return registerRoutes.handle(
        new Request("http://localhost/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                id: CREDENTIAL_ID,
                publicKey: { x: "0x01", y: "0x02", prefix: 4 },
                raw: "raw-registration",
                userAgent: "test",
                ...extra,
            }),
        })
    );
}

describe("POST /register", () => {
    beforeEach(() => {
        vi.mocked(verifyRegistrationResponse).mockResolvedValue({
            verified: true,
            registrationInfo: {
                credential: {
                    id: CREDENTIAL_ID,
                    publicKey: new Uint8Array([1, 2, 3]),
                    counter: 0,
                },
                credentialDeviceType: "singleDevice",
                credentialBackedUp: false,
            },
        } as never);
        mocks.createAuthenticator.mockReset().mockResolvedValue(true);
        mocks.getWalletAddress.mockReset().mockResolvedValue(WALLET);
        mocks.sessionForVerifiedCredential
            .mockReset()
            .mockResolvedValue({ address: WALLET });
        mocks.linkWalletToFingerprint.mockReset();
    });

    it("binds a new credential to its derived wallet", async () => {
        const response = await register({
            previousWallet: "0x2222222222222222222222222222222222222222",
        });

        expect(response.status).toBe(200);
        expect(mocks.createAuthenticator).toHaveBeenCalledWith(
            expect.objectContaining({
                _id: CREDENTIAL_ID,
                smartWalletAddress: WALLET,
            })
        );
        expect(mocks.sessionForVerifiedCredential).toHaveBeenCalledWith(
            expect.objectContaining({ fallbackWallet: WALLET })
        );
    });

    it("answers 409 for an already registered credential", async () => {
        mocks.createAuthenticator.mockResolvedValue(false);

        const response = await register();

        expect(response.status).toBe(409);
        expect(mocks.sessionForVerifiedCredential).not.toHaveBeenCalled();
        expect(mocks.linkWalletToFingerprint).not.toHaveBeenCalled();
    });

    it("rejects an id that is not the verified credential's", async () => {
        const response = await register({ id: "another-id" });

        expect(response.status).toBe(400);
        expect(mocks.createAuthenticator).not.toHaveBeenCalled();
    });
});
