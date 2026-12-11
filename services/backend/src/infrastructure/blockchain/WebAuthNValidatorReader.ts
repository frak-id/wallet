import {
    addresses,
    kernelDefaultValidatorAbi,
    legacyKernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import { type Address, isAddressEqual, keccak256, toHex } from "viem";
import { getCode, readContract } from "viem/actions";
import { viemClient } from "./client";

/**
 * On-chain reads needed to verify a wallet merge. Single-chain by design:
 * the deployment is pinned to `currentChainId`, so `viemClient` is the only client.
 */
export class WebAuthNValidatorReader {
    /**
     * Passkey registered for `authenticatorId` on the validator the wallet signs
     * through (its Kernel default). `null` when the wallet is undeployed, uses
     * another validator, or lacks the credential. Lookup key is `keccak256(toHex(id))`.
     */
    async getPasskey(params: {
        smartWallet: Address;
        authenticatorId: string;
    }): Promise<{ x: bigint; y: bigint } | null> {
        const validator = await this.getSigningValidator(params.smartWallet);
        if (!validator) {
            return null;
        }
        const authenticatorIdHash = keccak256(toHex(params.authenticatorId));
        const [storedId, pubKey] = await readContract(viemClient, {
            address: validator,
            abi: multiWebAuthNValidatorV2Abi,
            functionName: "getPasskey",
            args: [params.smartWallet, authenticatorIdHash],
        });
        // Validator returns the zero-hash + (0, 0) when the credential is
        // not registered on the wallet. Surface that as `null` so the
        // orchestrator can distinguish "not present" from "wrong key".
        if (
            storedId ===
                "0x0000000000000000000000000000000000000000000000000000000000000000" ||
            (pubKey.x === 0n && pubKey.y === 0n)
        ) {
            return null;
        }
        return { x: pubKey.x, y: pubKey.y };
    }

    /** Only the two known WebAuthN validators are trusted; RPC errors propagate. */
    private async getSigningValidator(
        smartWallet: Address
    ): Promise<Address | null> {
        const code = await getCode(viemClient, { address: smartWallet });
        if (!code || code === "0x") {
            return null;
        }
        const defaultValidator = await readContract(viemClient, {
            address: smartWallet,
            abi: kernelDefaultValidatorAbi,
            functionName: "getDefaultValidator",
        });
        if (
            isAddressEqual(
                defaultValidator,
                legacyKernelAddresses.webAuthNValidator
            )
        ) {
            return legacyKernelAddresses.webAuthNValidator;
        }
        if (isAddressEqual(defaultValidator, addresses.webAuthNValidator)) {
            return addresses.webAuthNValidator;
        }
        return null;
    }
}

export const webAuthNValidatorReader = new WebAuthNValidatorReader();
