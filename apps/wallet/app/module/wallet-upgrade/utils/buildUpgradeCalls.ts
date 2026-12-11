import {
    addresses,
    KernelWallet,
    kernelAddresses,
    kernelDefaultValidatorAbi,
    legacyKernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import {
    type Address,
    encodeFunctionData,
    type Hex,
    isAddressEqual,
    keccak256,
    toFunctionSelector,
    toHex,
    zeroAddress,
    zeroHash,
} from "viem";
import {
    doAddPassKeyFnAbi,
    setExecutionAbi,
} from "@/module/recovery/utils/abi";

export type UpgradePasskey = {
    authenticatorId: string;
    publicKey: { x: Hex; y: Hex };
};

export type OnChainPasskey = { hash: Hex; x: bigint; y: bigint };

export type LegacyExecution = {
    validAfter: number;
    validUntil: number;
    executor: Address;
    validator: Address;
};

/** What the builder reads from the wallet's legacy modules, injected so the builder stays pure. */
export type LegacyWalletReader = {
    getMainPasskey: (wallet: Address) => Promise<OnChainPasskey>;
    getPasskey: (wallet: Address, hash: Hex) => Promise<OnChainPasskey>;
    getRecoveryExecution: (
        wallet: Address,
        selector: Hex
    ) => Promise<LegacyExecution | null>;
    getRecoveryGuardian: (wallet: Address) => Promise<Address>;
};

export type UpgradeCall = { to: Address; data: Hex };

type BuildUpgradeCallsArgs = {
    wallet: Address;
    deployed: boolean;
    sessionPasskey: UpgradePasskey;
    /** Every credential the backend binds to the wallet; ignored for an undeployed wallet. */
    backendPasskeys: UpgradePasskey[];
    reader: LegacyWalletReader;
};

function hashOf(authenticatorId: string): Hex {
    return keccak256(toHex(authenticatorId));
}

function setDefaultValidatorCall(wallet: Address, main: OnChainPasskey) {
    return {
        to: wallet,
        data: encodeFunctionData({
            abi: kernelDefaultValidatorAbi,
            functionName: "setDefaultValidator",
            args: [
                addresses.webAuthNValidator,
                KernelWallet.getWebAuthNValidatorEnableData({
                    authenticatorIdHash: main.hash,
                    signerPubKey: { x: main.x, y: main.y },
                }),
            ],
        }),
    } satisfies UpgradeCall;
}

/** Passkeys other than the main one the wallet still accepts, with their on-chain public keys. */
async function readExtraPasskeys({
    wallet,
    mainHash,
    candidates,
    reader,
}: {
    wallet: Address;
    mainHash: Hex;
    candidates: UpgradePasskey[];
    reader: LegacyWalletReader;
}) {
    const hashes = [
        ...new Set(
            candidates.map(({ authenticatorId }) => hashOf(authenticatorId))
        ),
    ].filter((hash) => hash !== mainHash);
    const onChain = await Promise.all(
        hashes.map((hash) => reader.getPasskey(wallet, hash))
    );
    return onChain
        .map((passkey, index) => ({ ...passkey, hash: hashes[index] }))
        .filter(({ x, y }) => x !== 0n || y !== 0n);
}

/** The legacy recovery re-pointed at the patched recovery action, or `null` when none is set. */
async function buildRecoveryCall(
    wallet: Address,
    reader: LegacyWalletReader
): Promise<UpgradeCall | null> {
    const selector = toFunctionSelector(doAddPassKeyFnAbi);
    const execution = await reader.getRecoveryExecution(wallet, selector);
    if (
        !execution ||
        !isAddressEqual(
            execution.executor,
            legacyKernelAddresses.webAuthNRecoveryAction
        ) ||
        !isAddressEqual(execution.validator, kernelAddresses.ecdsaValidator)
    ) {
        return null;
    }
    const guardian = await reader.getRecoveryGuardian(wallet);
    if (isAddressEqual(guardian, zeroAddress)) return null;

    // `setExecution` re-runs the validator's `enable`, which rewrites the guardian
    return {
        to: wallet,
        data: encodeFunctionData({
            abi: [setExecutionAbi],
            functionName: "setExecution",
            args: [
                selector,
                addresses.webAuthNRecoveryAction,
                kernelAddresses.ecdsaValidator,
                execution.validUntil,
                execution.validAfter,
                guardian,
            ],
        }),
    };
}

/**
 * The calls moving a legacy-validator wallet onto the patched validator: install the main
 * passkey as default, re-register every other passkey, then re-point its recovery.
 */
export async function buildUpgradeCalls({
    wallet,
    deployed,
    sessionPasskey,
    backendPasskeys,
    reader,
}: BuildUpgradeCallsArgs): Promise<UpgradeCall[]> {
    if (!deployed) {
        return [
            setDefaultValidatorCall(wallet, {
                hash: hashOf(sessionPasskey.authenticatorId),
                x: BigInt(sessionPasskey.publicKey.x),
                y: BigInt(sessionPasskey.publicKey.y),
            }),
        ];
    }

    const main = await reader.getMainPasskey(wallet);
    if (main.hash === zeroHash || (main.x === 0n && main.y === 0n)) {
        throw new Error("Legacy wallet has no main passkey");
    }

    const extras = await readExtraPasskeys({
        wallet,
        mainHash: main.hash,
        candidates: [...backendPasskeys, sessionPasskey],
        reader,
    });
    const recoveryCall = await buildRecoveryCall(wallet, reader);

    return [
        setDefaultValidatorCall(wallet, main),
        ...extras.map(({ hash, x, y }) => ({
            to: addresses.webAuthNValidator,
            data: encodeFunctionData({
                abi: multiWebAuthNValidatorV2Abi,
                functionName: "addPassKey",
                args: [hash, x, y],
            }),
        })),
        ...(recoveryCall ? [recoveryCall] : []),
    ];
}
