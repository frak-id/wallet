import {
    getExecutionAbi,
    kernelAddresses,
    legacyKernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import { currentViemClient } from "@frak-labs/wallet-shared";
import {
    BaseError,
    ContractFunctionRevertedError,
    ContractFunctionZeroDataError,
    InternalRpcError,
} from "viem";
import { readContract } from "viem/actions";
import { ecdsaValidatorStorageAbi } from "@/module/recovery/utils/abi";
import type { LegacyWalletReader } from "./buildUpgradeCalls";

/**
 * A wallet with no recovery reads back as no code, zero data or a revert; any other
 * failure is a failed read. viem files an RPC -32603 (an RPC timeout) under a revert.
 */
function isNoRecoveryRead(error: unknown): boolean {
    if (!(error instanceof BaseError)) return false;
    if (error.walk((cause) => cause instanceof InternalRpcError)) return false;
    return !!error.walk(
        (cause) =>
            cause instanceof ContractFunctionZeroDataError ||
            cause instanceof ContractFunctionRevertedError
    );
}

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
