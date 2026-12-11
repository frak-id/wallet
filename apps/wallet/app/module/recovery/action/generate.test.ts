import { addresses, legacyKernelAddresses } from "@frak-labs/app-essentials";
import { getWalletWebAuthNModules } from "@frak-labs/wallet-shared";
import { decodeFunctionData } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setExecutionAbi } from "@/module/recovery/utils/abi";
import { generateRecoveryData } from "./generate";

vi.mock("@frak-labs/wallet-shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@frak-labs/wallet-shared")>()),
    getWalletWebAuthNModules: vi.fn(),
}));

const wallet = "0x1111111111111111111111111111111111111111";
const guardianAddress = "0x2222222222222222222222222222222222222222";

const executorOf = async () => {
    const { setupTxData } = await generateRecoveryData({
        wallet,
        guardianAddress,
        validAfter: 1,
        validUntil: 2,
    });
    const { args } = decodeFunctionData({
        abi: [setExecutionAbi],
        data: setupTxData,
    });
    return args[1];
};

describe("generateRecoveryData", () => {
    beforeEach(() => {
        vi.mocked(getWalletWebAuthNModules).mockReset();
    });

    it("sets the patched recovery action on a migrated wallet", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue({
            generation: "current",
            validator: addresses.webAuthNValidator,
            recoveryAction: addresses.webAuthNRecoveryAction,
            deployed: true,
        });

        await expect(executorOf()).resolves.toBe(
            addresses.webAuthNRecoveryAction
        );
        expect(getWalletWebAuthNModules).toHaveBeenCalledWith({
            wallet,
            passkey: undefined,
        });
    });

    it("sets the legacy recovery action on an unmigrated wallet", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue({
            generation: "legacy",
            validator: legacyKernelAddresses.webAuthNValidator,
            recoveryAction: legacyKernelAddresses.webAuthNRecoveryAction,
            deployed: true,
        });

        await expect(executorOf()).resolves.toBe(
            legacyKernelAddresses.webAuthNRecoveryAction
        );
    });

    it("resolves an undeployed wallet through its passkey", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue({
            generation: "legacy",
            validator: legacyKernelAddresses.webAuthNValidator,
            recoveryAction: legacyKernelAddresses.webAuthNRecoveryAction,
            deployed: false,
        });
        const passkey = {
            authenticatorId: "cred",
            publicKey: { x: "0x01", y: "0x02" },
        } as const;

        await generateRecoveryData({
            wallet,
            passkey,
            guardianAddress,
            validAfter: 1,
            validUntil: 2,
        });

        expect(getWalletWebAuthNModules).toHaveBeenCalledWith({
            wallet,
            passkey,
        });
    });

    it("refuses a wallet without a WebAuthN validator", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(null);

        await expect(executorOf()).rejects.toThrow(
            "Wallet has no WebAuthN validator"
        );
    });
});
