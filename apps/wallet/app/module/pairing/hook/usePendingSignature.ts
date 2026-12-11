import { getTargetPairingClient } from "@frak-labs/wallet-shared";
import { useStore } from "zustand";

/** Whether a paired device is waiting on a signature, whose drawer sits outside the modal store. */
export function usePendingSignature() {
    return useStore(
        getTargetPairingClient().store,
        (state) => state.pendingSignatures.size > 0
    );
}
