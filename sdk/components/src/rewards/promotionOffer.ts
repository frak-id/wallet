import type { EstimatedReward, RewardPromotion } from "@frak-labs/core-sdk";

/** A reward boosted by a Frak promotion, with the amount it replaces. */
export type PromotionOffer = {
    promotion: RewardPromotion;
    amount: string;
    regular: string;
    isTiered: boolean;
};

/** Kept apart from the notice copy: `useReward` runs in every component's eager bundle. */
export function promotionOffer({
    promotion,
    amount,
    regular,
    payoutType,
}: {
    promotion: RewardPromotion | undefined;
    amount: string | undefined;
    regular: string | undefined;
    payoutType: EstimatedReward["payoutType"] | undefined;
}): PromotionOffer | undefined {
    if (!promotion || !amount || !regular) return undefined;
    return { promotion, amount, regular, isTiered: payoutType === "tiered" };
}
