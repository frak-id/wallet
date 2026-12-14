import {
    addresses,
    getExecutionAbi,
    kernelAddresses,
    legacyKernelAddresses,
    multiWebAuthNValidatorV2Abi,
} from "@frak-labs/app-essentials";
import { getWalletWebAuthNModules } from "@frak-labs/wallet-shared";
import {
    type Address,
    BaseError,
    decodeFunctionData,
    encodeFunctionResult,
    type Hex,
    multicall3Abi,
    zeroAddress,
    zeroHash,
} from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ecdsaValidatorStorageAbi } from "@/module/recovery/utils/abi";
import { getCurrentRecoveryOption, isPasskeyRegisteredOnWallet } from "./get";

const rpc = vi.hoisted(() => ({
    reply: (_id: number, _request: { params?: unknown[] }): Response =>
        new Response(null, { status: 500 }),
}));

vi.mock("@frak-labs/wallet-shared", async (importOriginal) => {
    const { createFakeRpcClient } = await import("@/tests/fakeRpcClient");
    return {
        ...(await importOriginal<typeof import("@frak-labs/wallet-shared")>()),
        currentViemClient: createFakeRpcClient((id, request) =>
            rpc.reply(id, request)
        ),
        getWalletWebAuthNModules: vi.fn(),
    };
});

const wallet = "0x1111111111111111111111111111111111111111";

const jsonRpcResult = (result: string) => (id: number) =>
    Response.json({ jsonrpc: "2.0", id, result });
const jsonRpcError = (code: number, message: string) => (id: number) =>
    Response.json({ jsonrpc: "2.0", id, error: { code, message } });
const multicallResult = (success: boolean) =>
    jsonRpcResult(
        encodeFunctionResult({
            abi: multicall3Abi,
            functionName: "aggregate3",
            result: [{ success, returnData: "0x" }],
        })
    );

describe("getCurrentRecoveryOption", () => {
    beforeEach(() => {
        rpc.reply = jsonRpcResult("0x");
    });

    it("reads a wallet with no contract code as having no recovery", async () => {
        rpc.reply = multicallResult(true);

        await expect(getCurrentRecoveryOption({ wallet })).resolves.toBeNull();
    });

    it("reads a getExecution revert as having no recovery", async () => {
        rpc.reply = multicallResult(false);

        await expect(getCurrentRecoveryOption({ wallet })).resolves.toBeNull();
    });

    it("fails instead of reporting no recovery on an RPC internal error", async () => {
        rpc.reply = jsonRpcError(-32603, "Internal error");

        await expect(
            getCurrentRecoveryOption({ wallet })
        ).rejects.toBeInstanceOf(BaseError);
    });

    it("fails instead of reporting no recovery when the RPC cannot be reached", async () => {
        rpc.reply = () => new Response("upstream down", { status: 503 });

        await expect(
            getCurrentRecoveryOption({ wallet })
        ).rejects.toBeInstanceOf(BaseError);
    });
});

const guardian = "0x2222222222222222222222222222222222222222";

const multicallReturn = (returnData: Hex) =>
    jsonRpcResult(
        encodeFunctionResult({
            abi: multicall3Abi,
            functionName: "aggregate3",
            result: [{ success: true, returnData }],
        })
    );
const executionReturn = (executor: `0x${string}`) =>
    encodeFunctionResult({
        abi: [getExecutionAbi],
        functionName: "getExecution",
        result: {
            validAfter: 1,
            validUntil: 2,
            executor,
            validator: kernelAddresses.ecdsaValidator,
        },
    });
const guardianReturn = encodeFunctionResult({
    abi: [ecdsaValidatorStorageAbi],
    functionName: "ecdsaValidatorStorage",
    result: guardian,
});

describe("getCurrentRecoveryOption executor", () => {
    const answerInOrder = (...returns: Hex[]) => {
        rpc.reply = (id) => multicallReturn(returns.shift() ?? "0x")(id);
    };
    const modulesOf = (generation: "current" | "legacy") =>
        generation === "current"
            ? {
                  generation,
                  validator: addresses.webAuthNValidator,
                  recoveryAction: addresses.webAuthNRecoveryAction,
                  deployed: true,
              }
            : {
                  generation,
                  validator: legacyKernelAddresses.webAuthNValidator,
                  recoveryAction: legacyKernelAddresses.webAuthNRecoveryAction,
                  deployed: true,
              };

    beforeEach(() => {
        vi.mocked(getWalletWebAuthNModules).mockReset();
    });

    it.each([
        ["current", addresses.webAuthNRecoveryAction],
        ["legacy", legacyKernelAddresses.webAuthNRecoveryAction],
    ] as const)(
        "accepts the %s wallet's own recovery action",
        async (generation, executor) => {
            vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
                modulesOf(generation)
            );
            answerInOrder(executionReturn(executor), guardianReturn);

            await expect(
                getCurrentRecoveryOption({ wallet })
            ).resolves.toMatchObject({ executor, guardianAddress: guardian });
        }
    );

    it.each([
        ["current", legacyKernelAddresses.webAuthNRecoveryAction],
        ["legacy", addresses.webAuthNRecoveryAction],
    ] as const)(
        "ignores the other generation's action on a %s wallet",
        async (generation, executor) => {
            vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
                modulesOf(generation)
            );
            answerInOrder(executionReturn(executor), guardianReturn);

            await expect(
                getCurrentRecoveryOption({ wallet })
            ).resolves.toBeNull();
        }
    );

    it("ignores recovery on a wallet without a WebAuthN validator", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(null);
        answerInOrder(
            executionReturn(addresses.webAuthNRecoveryAction),
            guardianReturn
        );

        await expect(getCurrentRecoveryOption({ wallet })).resolves.toBeNull();
    });

    it("ignores an unknown executor", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
            modulesOf("current")
        );
        answerInOrder(
            executionReturn("0x3333333333333333333333333333333333333333"),
            guardianReturn
        );

        await expect(getCurrentRecoveryOption({ wallet })).resolves.toBeNull();
    });

    it("ignores an unset executor", async () => {
        answerInOrder(executionReturn(zeroAddress), guardianReturn);

        await expect(getCurrentRecoveryOption({ wallet })).resolves.toBeNull();
    });
});

describe("isPasskeyRegisteredOnWallet", () => {
    const passkey = {
        authenticatorId: "cred-id",
        publicKey: { x: "0x01", y: "0x02" },
    } as const;
    const passkeyReturn = (x: bigint) =>
        encodeFunctionResult({
            abi: multiWebAuthNValidatorV2Abi,
            functionName: "getPasskey",
            result: [zeroHash, { x, y: 2n }],
        });

    const answerPasskeyRead = (x: bigint) => {
        const targets: string[] = [];
        rpc.reply = (id, request) => {
            const [call] = request.params as [{ data: Hex }];
            const { args } = decodeFunctionData({
                abi: multicall3Abi,
                data: call.data,
            });
            const calls = Array.isArray(args?.[0]) ? args[0] : [];
            targets.push(...calls.map((c: { target: string }) => c.target));
            return multicallReturn(passkeyReturn(x))(id);
        };
        return targets;
    };
    const modulesOf = (validator: Address) => ({
        generation:
            validator === addresses.webAuthNValidator ? "current" : "legacy",
        validator,
        recoveryAction: addresses.webAuthNRecoveryAction,
        deployed: true,
    });

    beforeEach(() => {
        vi.mocked(getWalletWebAuthNModules).mockReset();
    });

    it.each([
        ["legacy", legacyKernelAddresses.webAuthNValidator],
        ["patched", addresses.webAuthNValidator],
    ] as const)(
        "reads the passkey on the wallet's %s validator",
        async (_, validator) => {
            vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
                modulesOf(validator) as never
            );
            const targets = answerPasskeyRead(1n);

            await expect(
                isPasskeyRegisteredOnWallet({ wallet, passkey })
            ).resolves.toBe(true);
            expect(getWalletWebAuthNModules).toHaveBeenCalledWith({ wallet });
            expect(targets).toEqual([validator]);
        }
    );

    it("falls back to the patched validator when the wallet has no WebAuthN module", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(null);
        const targets = answerPasskeyRead(1n);

        await isPasskeyRegisteredOnWallet({ wallet, passkey });

        expect(targets).toEqual([addresses.webAuthNValidator]);
    });

    it("reports a different stored key as not registered", async () => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
            modulesOf(addresses.webAuthNValidator) as never
        );
        answerPasskeyRead(9n);

        await expect(
            isPasskeyRegisteredOnWallet({ wallet, passkey })
        ).resolves.toBe(false);
    });
});
