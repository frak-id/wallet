import { kernelAddresses } from "@frak-labs/app-essentials";
import {
    type GeneratedRecoveryData,
    getWalletWebAuthNModules,
} from "@frak-labs/wallet-shared";
import {
    type Address,
    encodeFunctionData,
    type Hex,
    toFunctionSelector,
    zeroAddress,
} from "viem";
import {
    doAddPassKeyFnAbi,
    setExecutionAbi,
} from "@/module/recovery/utils/abi";

/**
 * Generate the recovery data, with the recovery action of the wallet's own
 * WebAuthN generation (the wrong one reverts `doAddPasskey` with `NotInitialized`)
 */
export async function generateRecoveryData({
    wallet,
    passkey,
    guardianAddress,
    validAfter,
    validUntil,
}: {
    wallet: Address;
    /** The passkey the wallet was derived from: an undeployed legacy wallet is only told apart through it */
    passkey?: { authenticatorId: string; publicKey: { x: Hex; y: Hex } };
    guardianAddress: Address;
    validAfter: number;
    validUntil: number;
}): Promise<GeneratedRecoveryData> {
    const modules = await getWalletWebAuthNModules({ wallet, passkey });
    if (!modules) {
        throw new Error("Wallet has no WebAuthN validator");
    }
    const addPasskeySelector = toFunctionSelector(doAddPassKeyFnAbi);

    // setExecution args are (selector, executor, validator, validUntil, validAfter, enableData)
    const txData = encodeFunctionData({
        abi: [setExecutionAbi],
        functionName: "setExecution",
        args: [
            addPasskeySelector,
            modules.recoveryAction,
            kernelAddresses.ecdsaValidator,
            validUntil,
            validAfter,
            guardianAddress,
        ],
    });
    return {
        guardianAddress,
        setupTxData: txData,
    };
}

/**
 * Disable recovery on-chain: re-run `setExecution` for the same selector with a
 * zero executor so `getCurrentRecoveryOption` reads back `null` and the burner
 * key can no longer add a passkey.
 */
export async function generateDisableRecoveryData(): Promise<{
    setupTxData: Hex;
}> {
    const addPasskeySelector = toFunctionSelector(doAddPassKeyFnAbi);

    const txData = encodeFunctionData({
        abi: [setExecutionAbi],
        functionName: "setExecution",
        args: [
            addPasskeySelector,
            zeroAddress,
            kernelAddresses.ecdsaValidator,
            0,
            0,
            zeroAddress,
        ],
    });
    return { setupTxData: txData };
}
