/** @jsxImportSource react */
import { addresses, legacyKernelAddresses } from "@frak-labs/app-essentials";
import { getWalletWebAuthNModules } from "@frak-labs/wallet-shared";
import { renderHook, waitFor } from "@testing-library/react";
import { readContract, waitForTransactionReceipt } from "viem/actions";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { MergeError } from "../errors";
import { buildMergeBundlerClient } from "../utils/buildMergeBundlerClient";
import { useSendAddPassKeyTx } from "./useSendAddPassKeyTx";

vi.mock("@frak-labs/wallet-shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@frak-labs/wallet-shared")>()),
    getWalletWebAuthNModules: vi.fn(),
}));
vi.mock("viem/actions", () => ({
    readContract: vi.fn(),
    waitForTransactionReceipt: vi.fn(),
}));
vi.mock("../utils/buildMergeBundlerClient", () => ({
    buildMergeBundlerClient: vi.fn(),
}));

const mutationArgs = {
    winner: "0x1111111111111111111111111111111111111111",
    winnerAuthenticatorId: "winner-cred",
    winnerPublicKey: { x: "0x01", y: "0x02" },
    loserAuthenticatorId: "loser-cred",
    loserPublicKey: { x: "0x03", y: "0x04" },
} as const;

const modulesOf = (generation: "current" | "legacy") => ({
    generation,
    validator:
        generation === "current"
            ? addresses.webAuthNValidator
            : legacyKernelAddresses.webAuthNValidator,
    recoveryAction: addresses.webAuthNRecoveryAction,
    deployed: true,
});

const bindingOnChain = (x: bigint) =>
    vi.mocked(readContract).mockResolvedValue(["0x00", { x, y: 4n }] as never);

describe("useSendAddPassKeyTx", () => {
    for (const [label, generation] of [
        ["patched", "current"],
        ["legacy", "legacy"],
    ] as const) {
        test(`reads and writes on the winner's ${label} validator`, async ({
            queryWrapper,
        }) => {
            const modules = modulesOf(generation);
            vi.mocked(getWalletWebAuthNModules).mockResolvedValue(modules);
            bindingOnChain(0n);
            const sendUserOperation = vi.fn().mockResolvedValue("0xuserop");
            vi.mocked(buildMergeBundlerClient).mockResolvedValue({
                sendUserOperation,
                waitForUserOperationReceipt: vi.fn().mockResolvedValue({
                    success: true,
                    receipt: { transactionHash: "0xtx" },
                }),
            } as never);
            vi.mocked(waitForTransactionReceipt).mockResolvedValue({
                transactionHash: "0xtx",
            } as never);

            const { result } = renderHook(
                () => useSendAddPassKeyTx({ transport: "local" }),
                { wrapper: queryWrapper.wrapper }
            );
            await result.current.mutateAsync(mutationArgs);

            expect(getWalletWebAuthNModules).toHaveBeenCalledWith({
                wallet: mutationArgs.winner,
                passkey: {
                    authenticatorId: mutationArgs.winnerAuthenticatorId,
                    publicKey: mutationArgs.winnerPublicKey,
                },
            });
            expect(vi.mocked(readContract).mock.calls[0]?.[1]).toMatchObject({
                address: modules.validator,
                args: [mutationArgs.winner, expect.any(String)],
            });
            expect(sendUserOperation).toHaveBeenCalledWith({
                calls: [{ to: modules.validator, data: expect.any(String) }],
            });
        });
    }

    test("skips the userOp when the loser passkey is already bound", async ({
        queryWrapper,
    }) => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(
            modulesOf("legacy")
        );
        bindingOnChain(3n);
        vi.mocked(buildMergeBundlerClient).mockClear();

        const { result } = renderHook(
            () => useSendAddPassKeyTx({ transport: "local" }),
            { wrapper: queryWrapper.wrapper }
        );
        await result.current.mutateAsync(mutationArgs);

        expect(buildMergeBundlerClient).not.toHaveBeenCalled();
    });

    test("fails when the winner has no WebAuthN validator", async ({
        queryWrapper,
    }) => {
        vi.mocked(getWalletWebAuthNModules).mockResolvedValue(null);
        vi.mocked(readContract).mockClear();

        const { result } = renderHook(
            () => useSendAddPassKeyTx({ transport: "local" }),
            { wrapper: queryWrapper.wrapper }
        );
        await expect(result.current.mutateAsync(mutationArgs)).rejects.toThrow(
            MergeError.WinnerValidatorUnsupported
        );

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(readContract).not.toHaveBeenCalled();
    });
});
