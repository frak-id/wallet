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
    decodeFunctionData,
    type Hex,
    keccak256,
    toFunctionSelector,
    toHex,
    zeroAddress,
    zeroHash,
} from "viem";
import { describe, expect, it, vi } from "vitest";
import {
    doAddPassKeyFnAbi,
    setExecutionAbi,
} from "@/module/recovery/utils/abi";
import {
    buildUpgradeCalls,
    type LegacyExecution,
    type LegacyWalletReader,
    type OnChainPasskey,
    type UpgradePasskey,
} from "./buildUpgradeCalls";

const WALLET: Address = "0x1111111111111111111111111111111111111111";
const GUARDIAN: Address = "0x2222222222222222222222222222222222222222";
const OTHER_EXECUTOR: Address = "0x3333333333333333333333333333333333333333";
const SELECTOR = toFunctionSelector(doAddPassKeyFnAbi);

const hashOf = (id: string) => keccak256(toHex(id));
const key = (n: number): { x: Hex; y: Hex } => ({
    x: toHex(n * 10 + 1, { size: 32 }),
    y: toHex(n * 10 + 2, { size: 32 }),
});
const passkey = (id: string, n: number): UpgradePasskey => ({
    authenticatorId: id,
    publicKey: key(n),
});
const onChain = (id: string, n: number): OnChainPasskey => ({
    hash: hashOf(id),
    x: BigInt(key(n).x),
    y: BigInt(key(n).y),
});

const MAIN = passkey("main", 1);
const PHONE = passkey("phone", 2);
const LAPTOP = passkey("laptop", 3);

const legacyRecovery: LegacyExecution = {
    validAfter: 100,
    validUntil: 900,
    executor: legacyKernelAddresses.webAuthNRecoveryAction,
    validator: kernelAddresses.ecdsaValidator,
};

function makeReader({
    main = onChain("main", 1),
    stored = {},
    execution = null,
    guardian = GUARDIAN,
}: {
    main?: OnChainPasskey;
    stored?: Record<string, OnChainPasskey>;
    execution?: LegacyExecution | null;
    guardian?: Address;
} = {}) {
    const reader = {
        getMainPasskey: vi.fn(async () => main),
        getPasskey: vi.fn(
            async (_wallet: Address, hash: Hex): Promise<OnChainPasskey> =>
                stored[hash] ?? { hash, x: 0n, y: 0n }
        ),
        getRecoveryExecution: vi.fn(async () => execution),
        getRecoveryGuardian: vi.fn(async () => guardian),
    } satisfies LegacyWalletReader;
    return reader;
}

const storedBy = (...passkeys: [string, number][]) =>
    Object.fromEntries(passkeys.map(([id, n]) => [hashOf(id), onChain(id, n)]));

function decodeDefaultValidator(data: Hex) {
    return decodeFunctionData({ abi: kernelDefaultValidatorAbi, data });
}

describe("buildUpgradeCalls", () => {
    it("installs the main passkey, adds the extras then re-points the recovery on a deployed wallet", async () => {
        const reader = makeReader({
            stored: storedBy(["phone", 2], ["laptop", 3]),
            execution: legacyRecovery,
        });

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [MAIN, PHONE, LAPTOP],
            reader,
        });

        expect(calls).toHaveLength(4);
        expect(calls.map(({ to }) => to)).toEqual([
            WALLET,
            addresses.webAuthNValidator,
            addresses.webAuthNValidator,
            WALLET,
        ]);
        expect(decodeDefaultValidator(calls[0].data)).toEqual({
            functionName: "setDefaultValidator",
            args: [
                addresses.webAuthNValidator,
                KernelWallet.getWebAuthNValidatorEnableData({
                    authenticatorIdHash: hashOf("main"),
                    signerPubKey: key(1),
                }),
            ],
        });
        const added = calls
            .slice(1, 3)
            .map(({ data }) =>
                decodeFunctionData({ abi: multiWebAuthNValidatorV2Abi, data })
            );
        expect(added).toEqual([
            {
                functionName: "addPassKey",
                args: [hashOf("phone"), BigInt(key(2).x), BigInt(key(2).y)],
            },
            {
                functionName: "addPassKey",
                args: [hashOf("laptop"), BigInt(key(3).x), BigInt(key(3).y)],
            },
        ]);
        expect(
            decodeFunctionData({ abi: [setExecutionAbi], data: calls[3].data })
        ).toEqual({
            functionName: "setExecution",
            args: [
                SELECTOR,
                addresses.webAuthNRecoveryAction,
                kernelAddresses.ecdsaValidator,
                900,
                100,
                GUARDIAN,
            ],
        });
    });

    it("only installs the main passkey on a deployed wallet with no other passkey nor recovery", async () => {
        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [MAIN],
            reader: makeReader(),
        });

        expect(calls).toHaveLength(1);
        expect(calls[0].to).toBe(WALLET);
    });

    it("installs the session passkey alone, without any read, on an undeployed wallet", async () => {
        const reader = makeReader();

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: false,
            sessionPasskey: MAIN,
            backendPasskeys: [PHONE],
            reader,
        });

        expect(calls).toHaveLength(1);
        expect(calls[0].to).toBe(WALLET);
        expect(decodeDefaultValidator(calls[0].data).args).toEqual([
            addresses.webAuthNValidator,
            KernelWallet.getWebAuthNValidatorEnableData({
                authenticatorIdHash: hashOf("main"),
                signerPubKey: key(1),
            }),
        ]);
        expect(reader.getMainPasskey).not.toHaveBeenCalled();
        expect(reader.getRecoveryExecution).not.toHaveBeenCalled();
    });

    it("dedupes a passkey listed by the backend and held by the session", async () => {
        const reader = makeReader({ stored: storedBy(["phone", 2]) });

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: PHONE,
            backendPasskeys: [PHONE, PHONE],
            reader,
        });

        expect(calls).toHaveLength(2);
        expect(reader.getPasskey).toHaveBeenCalledTimes(1);
    });

    it("adds the session passkey when the backend does not list it", async () => {
        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: PHONE,
            backendPasskeys: [],
            reader: makeReader({ stored: storedBy(["phone", 2]) }),
        });

        expect(calls).toHaveLength(2);
        expect(calls[1].to).toBe(addresses.webAuthNValidator);
    });

    it("never re-adds the main passkey, even when the backend lists it", async () => {
        const reader = makeReader({ stored: storedBy(["main", 1]) });

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [MAIN],
            reader,
        });

        expect(calls).toHaveLength(1);
        expect(reader.getPasskey).not.toHaveBeenCalled();
    });

    it("uses the on-chain public key over the backend one", async () => {
        const reader = makeReader({
            stored: { [hashOf("phone")]: onChain("phone", 9) },
        });

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [PHONE],
            reader,
        });

        expect(
            decodeFunctionData({
                abi: multiWebAuthNValidatorV2Abi,
                data: calls[1].data,
            }).args
        ).toEqual([hashOf("phone"), BigInt(key(9).x), BigInt(key(9).y)]);
    });

    it("ignores a passkey the legacy validator does not hold", async () => {
        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [PHONE, LAPTOP],
            reader: makeReader({ stored: storedBy(["laptop", 3]) }),
        });

        expect(calls).toHaveLength(2);
        expect(
            decodeFunctionData({
                abi: multiWebAuthNValidatorV2Abi,
                data: calls[1].data,
            }).args?.[0]
        ).toBe(hashOf("laptop"));
    });

    it.each([
        ["another executor", { executor: OTHER_EXECUTOR }],
        ["another validator", { validator: OTHER_EXECUTOR }],
        ["a cleared executor", { executor: zeroAddress }],
    ])("ignores a recovery set on %s", async (_, override) => {
        const reader = makeReader({
            execution: { ...legacyRecovery, ...override },
        });

        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [],
            reader,
        });

        expect(calls).toHaveLength(1);
        expect(reader.getRecoveryGuardian).not.toHaveBeenCalled();
    });

    it("ignores a legacy recovery whose guardian is unset", async () => {
        const calls = await buildUpgradeCalls({
            wallet: WALLET,
            deployed: true,
            sessionPasskey: MAIN,
            backendPasskeys: [],
            reader: makeReader({
                execution: legacyRecovery,
                guardian: zeroAddress,
            }),
        });

        expect(calls).toHaveLength(1);
    });

    it.each([
        ["hash", { hash: zeroHash, x: 1n, y: 2n }],
        ["key", { hash: hashOf("main"), x: 0n, y: 0n }],
    ])("throws when the legacy main passkey has a zero %s", async (_, main) => {
        await expect(
            buildUpgradeCalls({
                wallet: WALLET,
                deployed: true,
                sessionPasskey: MAIN,
                backendPasskeys: [],
                reader: makeReader({ main }),
            })
        ).rejects.toThrow("no main passkey");
    });
});
