import {
    addresses,
    KernelWallet,
    kernelAddresses,
    kernelDefaultValidatorAbi,
    legacyKernelAddresses,
} from "@frak-labs/app-essentials";
import { getSenderAddress } from "permissionless/actions";
import {
    type Address,
    type Client,
    concatHex,
    type Hex,
    isAddressEqual,
    keccak256,
    toHex,
} from "viem";
import { entryPoint06Address } from "viem/account-abstraction";
import { getCode, readContract } from "viem/actions";
import { currentViemClient } from "../../blockchain/provider";

export type WebAuthNModules = {
    generation: "current" | "legacy";
    validator: Address;
    recoveryAction: Address;
    deployed: boolean;
};

type Passkey = {
    authenticatorId: string;
    publicKey: { x: Hex; y: Hex };
};

const currentModules = {
    generation: "current",
    validator: addresses.webAuthNValidator,
    recoveryAction: addresses.webAuthNRecoveryAction,
} as const;

const legacyModules = {
    generation: "legacy",
    validator: legacyKernelAddresses.webAuthNValidator,
    recoveryAction: legacyKernelAddresses.webAuthNRecoveryAction,
} as const;

/**
 * Init code of a wallet derived on the unpatched validator, still needed to deploy one at its address
 */
export function getLegacyWebAuthNInitCode({
    authenticatorId,
    publicKey,
}: Passkey): Hex {
    return KernelWallet.getWebAuthNSmartWalletInitCode({
        authenticatorIdHash: keccak256(toHex(authenticatorId)),
        signerPubKey: publicKey,
        validator: legacyKernelAddresses.webAuthNValidator,
    });
}

/**
 * The WebAuthN validator (and its recovery action) a wallet signs through: its Kernel default
 * validator once deployed, otherwise the one its init code installs. Only an undeployed wallet
 * needs `passkey` to tell them apart, and it must be the passkey the address was derived from.
 * Returns `null` for a deployed wallet whose default validator is not a WebAuthN one.
 */
export async function getWalletWebAuthNModules({
    wallet,
    passkey,
    client = currentViemClient,
}: {
    wallet: Address;
    passkey?: Passkey;
    client?: Client;
}): Promise<WebAuthNModules | null> {
    const code = await getCode(client, { address: wallet });
    if (code && code !== "0x") {
        const validator = await readContract(client, {
            address: wallet,
            abi: kernelDefaultValidatorAbi,
            functionName: "getDefaultValidator",
        });
        if (isAddressEqual(validator, legacyModules.validator)) {
            return { ...legacyModules, deployed: true };
        }
        if (isAddressEqual(validator, currentModules.validator)) {
            return { ...currentModules, deployed: true };
        }
        return null;
    }

    if (!passkey) return { ...currentModules, deployed: false };

    const legacyAddress = await getSenderAddress(client, {
        initCode: concatHex([
            kernelAddresses.factory,
            getLegacyWebAuthNInitCode(passkey),
        ]),
        entryPointAddress: entryPoint06Address,
    });
    return isAddressEqual(legacyAddress, wallet)
        ? { ...legacyModules, deployed: false }
        : { ...currentModules, deployed: false };
}
