import {
    type Address,
    encodeAbiParameters,
    encodeFunctionData,
    type Hex,
} from "viem";
import { KernelInitAbi } from "../blockchain/abis/kernelAccountAbis";
import { addresses, kernelAddresses } from "../blockchain/addresses";

/**
 * The account creation ABI for a kernel smart account (from the KernelFactory)
 */
const createAccountAbi = [
    {
        inputs: [
            {
                internalType: "address",
                name: "_implementation",
                type: "address",
            },
            {
                internalType: "bytes",
                name: "_data",
                type: "bytes",
            },
            {
                internalType: "uint256",
                name: "_index",
                type: "uint256",
            },
        ],
        name: "createAccount",
        outputs: [
            {
                internalType: "address",
                name: "proxy",
                type: "address",
            },
        ],
        stateMutability: "payable",
        type: "function",
    },
] as const;

/**
 * Represent the layout of the calldata used for a webauthn signature
 */
const webAuthNValidatorEnablingLayout = [
    { name: "authenticatorIdHash", type: "bytes32" },
    { name: "x", type: "uint256" },
    { name: "y", type: "uint256" },
] as const;

/**
 * Encode the `enable` data of the WebAuthN validator, installing the given passkey as the main one
 */
function getWebAuthNValidatorEnableData({
    authenticatorIdHash,
    signerPubKey,
}: {
    authenticatorIdHash: Hex;
    signerPubKey: { x: Hex | bigint; y: Hex | bigint };
}): Hex {
    return encodeAbiParameters(webAuthNValidatorEnablingLayout, [
        authenticatorIdHash,
        BigInt(signerPubKey.x),
        BigInt(signerPubKey.y),
    ]);
}

/**
 * Get the account initialization code for a kernel smart account
 * @param authenticatorIdHash
 * @param signerPubKey
 * @param validator - The WebAuthN validator to install, the address is derived from it
 */
function getWebAuthNSmartWalletInitCode({
    authenticatorIdHash,
    signerPubKey,
    validator = addresses.webAuthNValidator,
}: {
    authenticatorIdHash: Hex;
    signerPubKey: { x: Hex; y: Hex };
    validator?: Address;
}): Hex {
    if (!signerPubKey) throw new Error("Owner account not found");

    const encodedPublicKey = getWebAuthNValidatorEnableData({
        authenticatorIdHash,
        signerPubKey,
    });

    // Build the account initialization data
    const initialisationData = encodeFunctionData({
        abi: KernelInitAbi,
        functionName: "initialize",
        args: [validator, encodedPublicKey],
    });

    // Build the account init code
    return encodeFunctionData({
        abi: createAccountAbi,
        functionName: "createAccount",
        args: [kernelAddresses.accountLogic, initialisationData, 0n],
    }) as Hex;
}

/**
 * Get the account initialization code for a fallback smart account (using a regular ecdsa key)
 * @param ecdsaAddress
 */
function getFallbackWalletInitCode({
    ecdsaAddress,
}: {
    ecdsaAddress: Hex;
}): Hex {
    if (!ecdsaAddress) throw new Error("Owner account not found");

    // Build the account initialization data
    const initialisationData = encodeFunctionData({
        abi: KernelInitAbi,
        functionName: "initialize",
        args: [kernelAddresses.ecdsaValidator, ecdsaAddress],
    });

    // Build the account init code
    return encodeFunctionData({
        abi: createAccountAbi,
        functionName: "createAccount",
        args: [kernelAddresses.accountLogic, initialisationData, 0n],
    }) as Hex;
}

export const KernelWallet = {
    getWebAuthNSmartWalletInitCode,
    getWebAuthNValidatorEnableData,
    getFallbackWalletInitCode,
};
