import {
    getExecutionAbi,
    kernelAddresses,
    legacyKernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import { currentViemClient } from "@frak-labs/wallet-shared";
import { readContract } from "viem/actions";
import { isNoRecoveryRead } from "@/module/recovery/action/get";
import { ecdsaValidatorStorageAbi } from "@/module/recovery/utils/abi";
import type { LegacyWalletReader } from "./buildUpgradeCalls";

/** Reads a wallet's passkeys and recovery from the unpatched validator and recovery modules. */
export const legacyWalletReader: LegacyWalletReader = {
    getMainPasskey: async (wallet) => {
        const [hash, { x, y }] = await readContract(currentViemClient, {
            address: legacyKernelAddresses.webAuthNValidator,
            abi: multiWebAuthNValidatorV2Abi,
            functionName: "getPasskey",
            args: [wallet],
        });
        return { hash, x, y };
    },
    getPasskey: async (wallet, hash) => {
        const [, { x, y }] = await readContract(currentViemClient, {
            address: legacyKernelAddresses.webAuthNValidator,
            abi: multiWebAuthNValidatorV2Abi,
            functionName: "getPasskey",
            args: [wallet, hash],
        });
        return { hash, x, y };
    },
    getRecoveryExecution: async (wallet, selector) => {
        try {
            return await readContract(currentViemClient, {
                address: wallet,
                abi: [getExecutionAbi],
                functionName: "getExecution",
                args: [selector],
            });
        } catch (error) {
            if (isNoRecoveryRead(error)) return null;
            throw error;
        }
    },
    getRecoveryGuardian: (wallet) =>
        readContract(currentViemClient, {
            address: kernelAddresses.ecdsaValidator,
            abi: [ecdsaValidatorStorageAbi],
            functionName: "ecdsaValidatorStorage",
            args: [wallet],
        }),
};
