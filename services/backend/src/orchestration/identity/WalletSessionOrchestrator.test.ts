import { legacyKernelAddresses } from "@frak-labs/app-essentials";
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

describe("WalletSessionOrchestrator.resolveWalletForVerifiedCredential", () => {
    const STORED = "0x00000000000000000000000000000000000000aa" as Address;
    const DERIVED = "0x00000000000000000000000000000000000000bb" as Address;
    const params = {
        credentialId: "cred-1",
        publicKey: { x: "0x01", y: "0x02" } as const,
    };

    function make(opts: {
        binding: { smartWalletAddress: Address } | null;
        stored: Address | null;
    }) {
        const walletBindingRepository = {
            getActiveBinding: vi.fn(async () => opts.binding),
            seedInitialBinding: vi.fn(async () => undefined),
        };
        const authenticatorRepository = {
            getByCredentialId: vi.fn(async () => ({
                smartWalletAddress: opts.stored,
            })),
        };
        const webAuthNService = {
            getWalletAddress: vi.fn(async () => DERIVED),
        };
        const orchestrator = new WalletSessionOrchestrator(
            walletBindingRepository as never,
            authenticatorRepository as never,
            webAuthNService as never,
            {} as never,
            {} as never,
            {} as never
        );
        return { orchestrator, walletBindingRepository, webAuthNService };
    }

    it("uses the stored wallet address and seeds the binding with it", async () => {
        const ctx = make({ binding: null, stored: STORED });

        await expect(
            ctx.orchestrator.resolveWalletForVerifiedCredential(params)
        ).resolves.toBe(STORED);
        expect(ctx.webAuthNService.getWalletAddress).not.toHaveBeenCalled();
        expect(
            ctx.walletBindingRepository.seedInitialBinding
        ).toHaveBeenCalledWith(
            expect.objectContaining({ smartWalletAddress: STORED })
        );
    });

    it("derives with the legacy validator when no address was stored", async () => {
        const ctx = make({ binding: null, stored: null });

        await expect(
            ctx.orchestrator.resolveWalletForVerifiedCredential(params)
        ).resolves.toBe(DERIVED);
        expect(ctx.webAuthNService.getWalletAddress).toHaveBeenCalledWith({
            authenticatorId: "cred-1",
            pubKey: params.publicKey,
            validator: legacyKernelAddresses.webAuthNValidator,
        });
        expect(
            ctx.walletBindingRepository.seedInitialBinding
        ).toHaveBeenCalledWith(
            expect.objectContaining({ smartWalletAddress: DERIVED })
        );
    });

    it("uses the caller's computed wallet when the row has no stored address", async () => {
        const ctx = make({ binding: null, stored: null });

        await expect(
            ctx.orchestrator.resolveWalletForVerifiedCredential({
                ...params,
                fallbackWallet: STORED,
            })
        ).resolves.toBe(STORED);
        expect(ctx.webAuthNService.getWalletAddress).not.toHaveBeenCalled();
    });

    it("keeps the active binding address untouched", async () => {
        const ctx = make({
            binding: { smartWalletAddress: WALLET },
            stored: STORED,
        });

        await expect(
            ctx.orchestrator.resolveWalletForVerifiedCredential(params)
        ).resolves.toBe(WALLET);
        expect(ctx.webAuthNService.getWalletAddress).not.toHaveBeenCalled();
        expect(
            ctx.walletBindingRepository.seedInitialBinding
        ).not.toHaveBeenCalled();
    });
});
