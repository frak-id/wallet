import { create } from "zustand";
import { persist } from "zustand/middleware";

type PromotionLaunchState = {
    /** Promotion codes whose launch screen this device already showed. */
    celebrated: Record<string, true>;
    markCelebrated: (code: string) => void;
};

export const promotionLaunchStore = create<PromotionLaunchState>()(
    persist(
        (set) => ({
            celebrated: {},
            markCelebrated: (code) =>
                set((state) => ({
                    celebrated: { ...state.celebrated, [code]: true },
                })),
        }),
        {
            name: "frak_promotion_launch_store",
            partialize: (state) => ({ celebrated: state.celebrated }),
        }
    )
);
