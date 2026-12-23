import { describe, expect, it, vi } from "vitest";

vi.mock("@backend-infrastructure", () => ({
    getBannedAuthenticatorIds: async () => new Set(["banned-credential"]),
    db: {
        select: () => ({
            from: () => ({
                where: () => ({
                    orderBy: async () => [
                        { authenticatorId: "allowed-credential" },
                        { authenticatorId: "banned-credential" },
                    ],
                }),
            }),
        }),
    },
}));

import { WalletBindingRepository } from "./WalletBindingRepository";

describe("WalletBindingRepository.getActiveAuthenticatorIdsByWallet", () => {
    it("leaves banned credentials out", async () => {
        const ids =
            await new WalletBindingRepository().getActiveAuthenticatorIdsByWallet(
                {
                    chainId: 42161,
                    smartWalletAddress:
                        "0x1111111111111111111111111111111111111111",
                }
            );

        expect(ids).toEqual(["allowed-credential"]);
    });
});
