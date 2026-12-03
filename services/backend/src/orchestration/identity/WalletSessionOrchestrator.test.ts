import type { Address } from "viem";
import { describe, expect, it, vi } from "vitest";
import { WalletSessionOrchestrator } from "./WalletSessionOrchestrator";

vi.mock("@backend-infrastructure", () => ({
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const WALLET = "0x1234567890abcdef1234567890abcdef12345678" as Address;
const SDK_JWT = { token: "sdk-jwt", expires: 1 };

function makeOrchestrator(resolve: () => Promise<{ groupId: string }>) {
    const walletJwtService = { mintForCredential: vi.fn() };
    const walletSdkSessionService = {
        generateSdkJwt: vi.fn(async () => SDK_JWT),
    };
    const authenticatorRepository = {
        getByCredentialId: vi.fn(async () => ({
            publicKey: { x: "0x01", y: "0x02" },
            transports: ["internal"],
        })),
    };
    const orchestrator = new WalletSessionOrchestrator(
        {} as never,
        authenticatorRepository as never,
        {} as never,
        walletJwtService as never,
        walletSdkSessionService as never,
        { resolve: vi.fn(resolve) } as never
    );
    return { orchestrator, walletJwtService, walletSdkSessionService };
}

describe("WalletSessionOrchestrator identity group claim", () => {
    it("puts the wallet's identity group in the SDK JWT", async () => {
        const ctx = makeOrchestrator(async () => ({ groupId: "group-1" }));

        const result = await ctx.orchestrator.mintSdkJwt({
            wallet: WALLET,
            additionalData: { demoPkey: "0xdead" },
        });

        expect(result).toBe(SDK_JWT);
        expect(ctx.walletSdkSessionService.generateSdkJwt).toHaveBeenCalledWith(
            {
                wallet: WALLET,
                additionalData: { demoPkey: "0xdead" },
                identityGroupId: "group-1",
            }
        );
    });

    it("still mints the SDK JWT when the group cannot be resolved", async () => {
        const ctx = makeOrchestrator(async () => {
            throw new Error("db down");
        });

        await expect(
            ctx.orchestrator.mintSdkJwt({ wallet: WALLET })
        ).resolves.toBe(SDK_JWT);
        expect(ctx.walletSdkSessionService.generateSdkJwt).toHaveBeenCalledWith(
            { wallet: WALLET, identityGroupId: undefined }
        );
    });

    it("passes the group to the session minted for a credential", async () => {
        const ctx = makeOrchestrator(async () => ({ groupId: "group-1" }));

        await ctx.orchestrator.mintSessionForExplicitWallet({
            credentialId: "cred-1",
            walletAddress: WALLET,
        });

        expect(ctx.walletJwtService.mintForCredential).toHaveBeenCalledWith(
            expect.objectContaining({
                walletAddress: WALLET,
                identityGroupId: "group-1",
            })
        );
    });
});
