import { addresses, legacyKernelAddresses } from "@frak-labs/app-essentials";
import { getSenderAddress } from "permissionless/actions";
import type { Address, Client } from "viem";
import { getCode, readContract } from "viem/actions";
import { beforeEach, vi } from "vitest";
import { describe, expect, test } from "../../../tests/vitest-fixtures";
import { getWalletWebAuthNModules } from "./webAuthNModules";

vi.mock("viem/actions", () => ({
    getCode: vi.fn(),
    readContract: vi.fn(),
}));

vi.mock("permissionless/actions", () => ({
    getSenderAddress: vi.fn(),
}));

vi.mock("../../blockchain/provider", () => ({
    currentViemClient: {},
}));

const wallet = "0x1111111111111111111111111111111111111111" as Address;
const client = {} as Client;
const passkey = {
    authenticatorId: "credential-id",
    publicKey: { x: "0x01", y: "0x02" },
} as const;

describe("getWalletWebAuthNModules", () => {
    beforeEach(() => {
        vi.mocked(getCode).mockReset();
        vi.mocked(readContract).mockReset();
        vi.mocked(getSenderAddress).mockReset();
    });

    describe("deployed wallet", () => {
        beforeEach(() => {
            vi.mocked(getCode).mockResolvedValue("0x60");
        });

        test("resolves legacy modules from the legacy default validator", async () => {
            vi.mocked(readContract).mockResolvedValue(
                legacyKernelAddresses.webAuthNValidator
            );

            await expect(
                getWalletWebAuthNModules({ wallet, client })
            ).resolves.toEqual({
                generation: "legacy",
                validator: legacyKernelAddresses.webAuthNValidator,
                recoveryAction: legacyKernelAddresses.webAuthNRecoveryAction,
                deployed: true,
            });
        });

        test("resolves current modules from the patched default validator", async () => {
            vi.mocked(readContract).mockResolvedValue(
                addresses.webAuthNValidator.toLowerCase() as Address
            );

            await expect(
                getWalletWebAuthNModules({ wallet, client })
            ).resolves.toEqual({
                generation: "current",
                validator: addresses.webAuthNValidator,
                recoveryAction: addresses.webAuthNRecoveryAction,
                deployed: true,
            });
        });

        test("returns null for a non WebAuthN default validator", async () => {
            vi.mocked(readContract).mockResolvedValue(
                "0xd9AB5096a832b9ce79914329DAEE236f8Eea0390"
            );

            await expect(
                getWalletWebAuthNModules({ wallet, client, passkey })
            ).resolves.toBeNull();
            expect(getSenderAddress).not.toHaveBeenCalled();
        });

        test("propagates RPC errors", async () => {
            vi.mocked(readContract).mockRejectedValue(new Error("rpc down"));

            await expect(
                getWalletWebAuthNModules({ wallet, client })
            ).rejects.toThrow("rpc down");
        });
    });

    describe("undeployed wallet", () => {
        beforeEach(() => {
            vi.mocked(getCode).mockResolvedValue(undefined);
        });

        test("defaults to current modules without a passkey", async () => {
            await expect(
                getWalletWebAuthNModules({ wallet, client })
            ).resolves.toMatchObject({
                generation: "current",
                deployed: false,
            });
            expect(getSenderAddress).not.toHaveBeenCalled();
        });

        test("resolves legacy modules when the legacy derivation is the wallet", async () => {
            vi.mocked(getSenderAddress).mockResolvedValue(wallet);

            await expect(
                getWalletWebAuthNModules({ wallet, client, passkey })
            ).resolves.toMatchObject({ generation: "legacy", deployed: false });
        });

        test("resolves current modules when the legacy derivation differs", async () => {
            vi.mocked(getSenderAddress).mockResolvedValue(
                "0x2222222222222222222222222222222222222222"
            );

            await expect(
                getWalletWebAuthNModules({ wallet, client, passkey })
            ).resolves.toMatchObject({
                generation: "current",
                deployed: false,
            });
        });
    });
});
