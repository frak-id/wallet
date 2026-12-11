import { KernelWallet } from "@frak-labs/app-essentials";
import {
    type Address,
    type Chain,
    type Client,
    type Hex,
    keccak256,
    type Transport,
    toHex,
} from "viem";
import type { P256PubKey } from "../../types/WebAuthN";
import { type BaseFrakSmartAccount, baseFrakWallet } from "./baseFrakWallet";
import { getStubSignature } from "./webAuthN";
import { getLegacyWebAuthNInitCode } from "./webAuthNModules";

/**
 * Build a kernel smart account from a webauthn credential
 * @param client
 * @param authenticatorId
 * @param signerPubKey
 * @param signatureProvider
 * @param deployedAccountAddress
 */
export async function frakWalletSmartAccount<
    TTransport extends Transport,
    TChain extends Chain,
>(
    client: Client<TTransport, TChain>,
    {
        authenticatorId,
        signerPubKey,
        signatureProvider,
        preDeterminedAccountAddress,
    }: {
        authenticatorId: string;
        signerPubKey: P256PubKey;
        signatureProvider: ({ hash }: { hash: Hex }) => Promise<Hex>;
        preDeterminedAccountAddress?: Address;
    }
): Promise<BaseFrakSmartAccount> {
    const authenticatorIdHash = keccak256(toHex(authenticatorId));
    // Helper to generate the init code for the smart account
    const generateInitCode = () =>
        KernelWallet.getWebAuthNSmartWalletInitCode({
            authenticatorIdHash,
            signerPubKey,
        });

    // Get the stub signature
    const stubSignature = getStubSignature({ authenticatorIdHash });

    return baseFrakWallet(client, {
        stubSignature,
        getSignature: signatureProvider,
        generateInitCode,
        generateLegacyInitCode: () =>
            getLegacyWebAuthNInitCode({
                authenticatorId,
                publicKey: signerPubKey,
            }),
        preDeterminedAccountAddress,
    });
}
