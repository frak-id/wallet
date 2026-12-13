import {
    addresses,
    getExecutionAbi,
    kernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import type { CurrentRecovery } from "@frak-labs/wallet-shared";
import {
    currentViemClient,
    getWalletWebAuthNModules,
} from "@frak-labs/wallet-shared";
import { tryit } from "radash";
import {
    type Address,
    BaseError,
    ContractFunctionRevertedError,
    ContractFunctionZeroDataError,
    type Hex,
    hexToBigInt,
    InternalRpcError,
    isAddressEqual,
    keccak256,
    toFunctionSelector,
    toHex,
    zeroAddress,
} from "viem";
import { readContract } from "viem/actions";
import {
    doAddPassKeyFnAbi,
    ecdsaValidatorStorageAbi,
} from "@/module/recovery/utils/abi";

/**
 * Get the current recovery options for the given wallet
 * @param wallet
 * @param chainId
 */
export async function getCurrentRecoveryOption({
    wallet,
}: {
    wallet: Address;
}): Promise<CurrentRecovery | null> {
    // Get the recovery selector
    const addPasskeySelector = toFunctionSelector(doAddPassKeyFnAbi);

    // Query the kernel wallet to see the current recovery options
    const [readError, recoveryOption] = await tryit(() =>
        readContract(currentViemClient, {
            address: wallet,
            abi: [getExecutionAbi],
            functionName: "getExecution",
            args: [addPasskeySelector],
        })
    )();
    if (readError) {
        if (isNoRecoveryRead(readError)) return null;
        throw readError;
    }
    if (!recoveryOption) {
        return null;
    }

    if (
        isAddressEqual(recoveryOption.executor, zeroAddress) ||
        !isAddressEqual(
            recoveryOption.validator,
            kernelAddresses.ecdsaValidator
        )
    ) {
        return null;
    }
    // An action of the other generation adds passkeys to a validator the wallet doesn't sign with
    const modules = await getWalletWebAuthNModules({ wallet });
    if (
        !modules ||
        !isAddressEqual(recoveryOption.executor, modules.recoveryAction)
    ) {
        return null;
    }

    // Fetch the burner wallet associated with the recovery
    const guardianAddress = await readContract(currentViemClient, {
        address: kernelAddresses.ecdsaValidator,
        abi: [ecdsaValidatorStorageAbi],
        functionName: "ecdsaValidatorStorage",
        args: [wallet],
    });
    if (isAddressEqual(guardianAddress, zeroAddress)) {
        return null;
    }

    return {
        executor: recoveryOption.executor,
        guardianAddress,
        validAfter: recoveryOption.validAfter,
        validUntil: recoveryOption.validUntil,
    };
}

/**
 * No code at the address (wallet never deployed) or a revert means no recovery;
 * any other error is a failed read. viem files a JSON-RPC -32603 (what eRPC
 * answers on its own timeouts) under a revert, so an InternalRpcError in the
 * chain disqualifies it.
 */
export function isNoRecoveryRead(error: unknown): boolean {
    if (!(error instanceof BaseError)) return false;
    if (error.walk((cause) => cause instanceof InternalRpcError)) return false;
    return !!error.walk(
        (cause) =>
            cause instanceof ContractFunctionZeroDataError ||
            cause instanceof ContractFunctionRevertedError
    );
}

/**
 * Whether `passkey` is already registered on `wallet` in the on-chain WebAuthn
 * validator (the wallet's own, falling back to the patched one). Lets recovery retries resume from chain state instead of local
 * progress flags (the validator stores `keccak256(authenticatorId)` as key).
 */
export async function isPasskeyRegisteredOnWallet({
    wallet,
    passkey,
}: {
    wallet: Address;
    passkey: { authenticatorId: string; publicKey: { x: Hex; y: Hex } };
}): Promise<boolean> {
    const modules = await getWalletWebAuthNModules({ wallet });
    const [, pubKey] = await readContract(currentViemClient, {
        address: modules?.validator ?? addresses.webAuthNValidator,
        abi: multiWebAuthNValidatorV2Abi,
        functionName: "getPasskey",
        args: [wallet, keccak256(toHex(passkey.authenticatorId))],
    });
    return (
        pubKey.x === hexToBigInt(passkey.publicKey.x) &&
        pubKey.y === hexToBigInt(passkey.publicKey.y)
    );
}
