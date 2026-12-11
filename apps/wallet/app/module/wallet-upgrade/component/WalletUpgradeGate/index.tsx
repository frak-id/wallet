import { recordError, trackEvent } from "@frak-labs/wallet-shared";
import { useEffect } from "react";
import { modalStore } from "@/module/stores/modalStore";
import { useWalletUpgradeNeeded } from "@/module/wallet-upgrade/hook/useWalletUpgradeNeeded";

const selectUpgradeOpen = (state: ReturnType<typeof modalStore.getState>) =>
    state.modal?.id === "walletUpgrade" ||
    state.stack.some((modal) => modal.id === "walletUpgrade");

/**
 * Keeps the blocking upgrade modal open while the wallet needs it. Back gestures and
 * navigations clear the modal stack, so it reopens whenever it disappears unfinished.
 */
export function WalletUpgradeGate() {
    const { data: needed, error } = useWalletUpgradeNeeded();
    const isOpen = modalStore(selectUpgradeOpen);

    useEffect(() => {
        if (error) {
            recordError(error, {
                context: { stage: "wallet_upgrade_detection" },
            });
        }
    }, [error]);

    useEffect(() => {
        // Read fresh: a re-run before the next render must not open it twice.
        if (!needed || selectUpgradeOpen(modalStore.getState())) return;
        trackEvent("wallet_upgrade_viewed");
        modalStore.getState().openModal({ id: "walletUpgrade" });
    }, [needed, isOpen]);

    return null;
}
