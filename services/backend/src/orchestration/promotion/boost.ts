import type {
    EstimatedReward,
    EstimatedRewardItem,
} from "../../domain/campaign/schemas";
import {
    boostsRecipient,
    type PromotionSelect,
    toRewardPromotion,
} from "../../domain/promotion";

type TokenAmount = {
    amount: number;
    eurAmount: number;
    usdAmount: number;
    gbpAmount: number;
};

/** Six decimals, the precision rewards are computed at. */
export function roundRewardAmount(value: number): number {
    return Math.round(value * 1_000_000) / 1_000_000;
}

function scaleAmount(value: TokenAmount, multiplier: number): TokenAmount {
    return {
        amount: roundRewardAmount(value.amount * multiplier),
        eurAmount: roundRewardAmount(value.eurAmount * multiplier),
        usdAmount: roundRewardAmount(value.usdAmount * multiplier),
        gbpAmount: roundRewardAmount(value.gbpAmount * multiplier),
    };
}

/** The reward a user earns while `multiplier` applies: every amount, percent and cap scaled. */
export function boostEstimatedReward(
    reward: EstimatedReward,
    multiplier: number
): EstimatedReward {
    switch (reward.payoutType) {
        case "fixed":
            return {
                ...reward,
                amount: scaleAmount(reward.amount, multiplier),
            };
        case "percentage":
            return {
                ...reward,
                percent: roundRewardAmount(reward.percent * multiplier),
                maxAmount:
                    reward.maxAmount &&
                    scaleAmount(reward.maxAmount, multiplier),
                minAmount:
                    reward.minAmount &&
                    scaleAmount(reward.minAmount, multiplier),
            };
        case "tiered":
            return {
                ...reward,
                tiers: reward.tiers.map((tier) =>
                    "percent" in tier
                        ? {
                              ...tier,
                              percent: roundRewardAmount(
                                  tier.percent * multiplier
                              ),
                          }
                        : {
                              ...tier,
                              amount: scaleAmount(tier.amount, multiplier),
                          }
                ),
            };
    }
}

/**
 * Boosts the sides `promotion` covers and keeps their unboosted rewards under
 * `promotion.regular`; an item with no boosted side is returned untouched.
 * A plan is returned untouched too: its steps are held when created, so no boost pays them.
 */
export function applyPromotionToItem<
    T extends Pick<
        EstimatedRewardItem,
        "referrer" | "referee" | "promotion" | "subscription"
    >,
>(item: T, promotion: PromotionSelect): T {
    if (item.subscription) return item;
    const covered = (recipient: "referrer" | "referee") =>
        boostsRecipient(promotion, recipient) ? item[recipient] : undefined;
    const regular = {
        referrer: covered("referrer"),
        referee: covered("referee"),
    };
    if (!(regular.referrer || regular.referee)) return item;
    const boost = (reward: EstimatedReward | undefined) =>
        reward && boostEstimatedReward(reward, promotion.multiplier);
    return {
        ...item,
        referrer: boost(regular.referrer) ?? item.referrer,
        referee: boost(regular.referee) ?? item.referee,
        promotion: { ...toRewardPromotion(promotion), regular },
    };
}
