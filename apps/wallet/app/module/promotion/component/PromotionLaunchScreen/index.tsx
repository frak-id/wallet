import { trackEvent } from "@frak-labs/wallet-shared";
import { useEffect } from "react";
import { useLivePromotion } from "@/module/explorer/hook/useLivePromotion";
import { usePendingSignature } from "@/module/pairing/hook/usePendingSignature";
import { promotionLaunchStore } from "@/module/promotion/stores/promotionLaunchStore";
import { modalStore } from "@/module/stores/modalStore";

/** Opens the promotion launch screen once per promotion and device, never over another modal. */
export function PromotionLaunchScreen() {
    const promotion = useLivePromotion({ freshOnly: true });
    const isModalOpen = modalStore((s) => s.modal !== null);
    const isSigning = usePendingSignature();

    useEffect(() => {
        if (!promotion || isModalOpen || isSigning) return;
        const store = promotionLaunchStore.getState();
        // Read fresh, not from the render: a re-run, or a modal opened earlier in this commit, must win.
        if (store.celebrated[promotion.code]) return;
        if (modalStore.getState().modal) return;
        store.markCelebrated(promotion.code);
        trackEvent("promotion_screen_viewed", { code: promotion.code });
        modalStore.getState().openModal({ id: "promotionLaunch", promotion });
    }, [promotion, isModalOpen, isSigning]);

    return null;
}
