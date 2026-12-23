import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { isoCBOR } from "@simplewebauthn/server/helpers";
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
// P-256 key with x = 1 and y = 2, in COSE form
const COSE_KEY = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, new Uint8Array(32).fill(1, 31)],
        [-3, new Uint8Array(32).fill(2, 31)],
    ])
);

function register(extra: Record<string, unknown> = {}) {
    return registerRoutes.handle(
        new Request("http://localhost/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                id: CREDENTIAL_ID,
                publicKey: { x: "0x1", y: "0x2", prefix: 4 },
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
                    publicKey: COSE_KEY,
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

    it.each([
        ["id", { id: "another-id" }],
        ["public key", { publicKey: { x: "0x1", y: "0x3", prefix: 4 } }],
    ])(
        "rejects a %s that is not the verified credential's",
        async (_, body) => {
            const response = await register(body);

            expect(response.status).toBe(400);
            expect(mocks.createAuthenticator).not.toHaveBeenCalled();
        }
    );
});
