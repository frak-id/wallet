import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    getModules: vi.fn(),
    passkeysGet: vi.fn(),
    trackEvent: vi.fn(),
    sendUserOperation: vi.fn(),
    waitForUserOperationReceipt: vi.fn(),
    waitForTransactionReceipt: vi.fn(),
    buildUpgradeCalls: vi.fn(),
}));

const SESSION = {
    address: "0x1111111111111111111111111111111111111111" as const,
    authenticatorId: "main",
    publicKey: { x: "0x01", y: "0x02" },
    token: "token",
};

vi.mock("@frak-labs/wallet-shared", () => ({
    authenticatedWalletApi: {
        auth: { passkeys: { get: mocks.passkeysGet } },
    },
    currentViemClient: {},
    getSafeSession: () => SESSION,
    getWalletWebAuthNModules: mocks.getModules,
    recordError: vi.fn(),
    trackEvent: mocks.trackEvent,
}));
vi.mock("viem/actions", () => ({
    waitForTransactionReceipt: mocks.waitForTransactionReceipt,
}));
vi.mock("@/module/walletMerge/utils/buildMergeBundlerClient", () => ({
    buildMergeBundlerClient: async () => ({
        sendUserOperation: mocks.sendUserOperation,
        waitForUserOperationReceipt: mocks.waitForUserOperationReceipt,
    }),
}));
vi.mock("@/module/wallet-upgrade/utils/buildUpgradeCalls", () => ({
    buildUpgradeCalls: mocks.buildUpgradeCalls,
}));
vi.mock("@/module/wallet-upgrade/utils/legacyWalletReader", () => ({
    legacyWalletReader: {},
}));

import { walletUpgradeKey } from "@/module/wallet-upgrade/queryKeys/walletUpgrade";
import { useUpgradeWallet } from "./useUpgradeWallet";

const legacy = { generation: "legacy", deployed: true };
const current = { generation: "current", deployed: true };
const CALLS = [{ to: SESSION.address, data: "0x00" }];

function setup() {
    const queryClient = new QueryClient();
    queryClient.setQueryData(walletUpgradeKey.detection(SESSION.address), true);
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
    const { result } = renderHook(() => useUpgradeWallet(), { wrapper });
    const run = () => act(() => result.current.mutateAsync(undefined));
    const detection = () =>
        queryClient.getQueryData(walletUpgradeKey.detection(SESSION.address));
    return { result, run, detection };
}

describe("useUpgradeWallet", () => {
    beforeEach(() => {
        for (const mock of Object.values(mocks)) mock.mockReset();
        mocks.passkeysGet.mockResolvedValue({
            data: { passkeys: [] },
            error: null,
        });
        mocks.buildUpgradeCalls.mockResolvedValue(CALLS);
        mocks.sendUserOperation.mockResolvedValue("0xhash");
        mocks.waitForUserOperationReceipt.mockResolvedValue({
            success: true,
            receipt: { transactionHash: "0xtx" },
        });
    });

    it("sends the built calls in one userOp and marks the wallet upgraded", async () => {
        mocks.getModules.mockResolvedValue(legacy);
        const { run, detection } = setup();

        await run();

        expect(mocks.buildUpgradeCalls).toHaveBeenCalledWith(
            expect.objectContaining({
                wallet: SESSION.address,
                deployed: true,
                backendPasskeys: [],
            })
        );
        expect(mocks.sendUserOperation).toHaveBeenCalledWith({ calls: CALLS });
        expect(mocks.trackEvent).toHaveBeenCalledWith(
            "wallet_upgrade_succeeded",
            { call_count: 1 }
        );
        expect(detection()).toBe(false);
    });

    it("sends nothing when the wallet is already on the patched validator", async () => {
        mocks.getModules.mockResolvedValue(current);
        const { run, detection } = setup();

        await run();

        expect(mocks.sendUserOperation).not.toHaveBeenCalled();
        expect(detection()).toBe(false);
    });

    it("fails without sending when the backend passkeys cannot be fetched", async () => {
        mocks.getModules.mockResolvedValue(legacy);
        mocks.passkeysGet.mockResolvedValue({ data: null, error: "down" });
        const { run, result } = setup();

        await expect(run()).rejects.toBe("down");

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(mocks.sendUserOperation).not.toHaveBeenCalled();
        expect(mocks.trackEvent).toHaveBeenCalledWith("wallet_upgrade_failed");
    });

    it("fails when the userOp reverts and the wallet is still legacy", async () => {
        mocks.getModules.mockResolvedValue(legacy);
        mocks.waitForUserOperationReceipt.mockResolvedValue({ success: false });
        const { run, detection } = setup();

        await expect(run()).rejects.toThrow("reverted");

        expect(detection()).toBe(true);
    });

    it("succeeds when the receipt wait fails but the wallet is now upgraded", async () => {
        mocks.getModules
            .mockResolvedValueOnce(legacy)
            .mockResolvedValueOnce(current);
        mocks.waitForUserOperationReceipt.mockRejectedValue(
            new Error("timeout")
        );
        const { run, detection } = setup();

        await run();

        expect(detection()).toBe(false);
    });
});
