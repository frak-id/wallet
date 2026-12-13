import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { upgradeNeeded, trackEvent, recordError } = vi.hoisted(() => ({
    upgradeNeeded: {
        data: undefined as boolean | undefined,
        error: null as Error | null,
    },
    trackEvent: vi.fn(),
    recordError: vi.fn(),
}));

vi.mock("@frak-labs/wallet-shared", () => ({ trackEvent, recordError }));
vi.mock("@/module/wallet-upgrade/hook/useWalletUpgradeNeeded", () => ({
    useWalletUpgradeNeeded: () => upgradeNeeded,
}));

import { modalStore } from "@/module/stores/modalStore";
import { WalletUpgradeGate } from "./index";

describe("WalletUpgradeGate", () => {
    beforeEach(() => {
        trackEvent.mockClear();
        recordError.mockClear();
        upgradeNeeded.error = null;
        modalStore.setState({ modal: null, stack: [] });
    });

    it("reports a failed detection instead of failing silently", () => {
        upgradeNeeded.data = undefined;
        upgradeNeeded.error = new Error("rpc down");

        render(<WalletUpgradeGate />);

        expect(recordError).toHaveBeenCalledWith(upgradeNeeded.error, {
            context: { stage: "wallet_upgrade_detection" },
        });
        expect(modalStore.getState().modal).toBeNull();
    });

    it("opens the upgrade modal once when the wallet needs it, even under a double effect", () => {
        upgradeNeeded.data = true;

        render(
            <StrictMode>
                <WalletUpgradeGate />
            </StrictMode>
        );

        expect(modalStore.getState().modal).toEqual({ id: "walletUpgrade" });
        expect(modalStore.getState().stack).toEqual([]);
        const viewed = trackEvent.mock.calls.filter(
            ([name]) => name === "wallet_upgrade_viewed"
        );
        expect(viewed).toHaveLength(1);
    });

    it.each([
        ["is up to date", false],
        ["is still being detected", undefined],
    ])("stays closed while the wallet %s", (_, data) => {
        upgradeNeeded.data = data;

        render(<WalletUpgradeGate />);

        expect(modalStore.getState().modal).toBeNull();
    });

    it("reopens the modal when a back gesture or navigation cleared it unfinished", () => {
        upgradeNeeded.data = true;
        render(<WalletUpgradeGate />);

        act(() => modalStore.getState().dismissAll());

        expect(modalStore.getState().modal).toEqual({ id: "walletUpgrade" });
    });

    it("does not stack a second upgrade modal beneath another modal", () => {
        upgradeNeeded.data = true;
        render(<WalletUpgradeGate />);

        act(() => modalStore.getState().openModal({ id: "welcomeDetail" }));

        expect(modalStore.getState().modal).toEqual({ id: "welcomeDetail" });
        expect(modalStore.getState().stack).toEqual([{ id: "walletUpgrade" }]);
    });

    it("stays closed once the upgrade is done", () => {
        upgradeNeeded.data = true;
        const { rerender } = render(<WalletUpgradeGate />);

        upgradeNeeded.data = false;
        act(() => modalStore.getState().closeModal());
        rerender(<WalletUpgradeGate />);

        expect(modalStore.getState().modal).toBeNull();
    });
});
