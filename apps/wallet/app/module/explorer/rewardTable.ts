import type { EstimatedReward, SubscriptionRewards } from "@frak-labs/core-sdk";
import { isMatchedItemsBasis } from "@frak-labs/core-sdk/rewards";

type TieredReward = Extract<EstimatedReward, { payoutType: "tiered" }>;
type RewardTier = TieredReward["tiers"][number];

export type RewardCell =
    | { kind: "amount"; eur: number }
    | { kind: "percent"; percent: number; matchedItems: boolean };

export type RewardRange =
    | { kind: "every" }
    | { kind: "below"; max: number }
    | { kind: "between"; min: number; max: number }
    | { kind: "from"; min: number };

export type RewardTableRow = {
    range: RewardRange;
    cells: (RewardCell | undefined)[];
};

const isTiered = (reward: EstimatedReward): reward is TieredReward =>
    reward.payoutType === "tiered";

function tierCell(tier: RewardTier, matchedItems: boolean): RewardCell {
    return "amount" in tier
        ? { kind: "amount", eur: tier.amount.eurAmount }
        : { kind: "percent", percent: tier.percent, matchedItems };
}

function flatCell(reward: Exclude<EstimatedReward, TieredReward>): RewardCell {
    return reward.payoutType === "fixed"
        ? { kind: "amount", eur: reward.amount.eurAmount }
        : {
              kind: "percent",
              percent: reward.percent,
              matchedItems: isMatchedItemsBasis(reward),
          };
}

function cellAt(
    reward: EstimatedReward,
    start: number
): RewardCell | undefined {
    if (!isTiered(reward)) return flatCell(reward);
    const tier = reward.tiers.find(
        (candidate) =>
            candidate.minValue <= start &&
            (candidate.maxValue == null || start < candidate.maxValue)
    );
    return tier && tierCell(tier, isMatchedItemsBasis(reward));
}

function rangeOf(start: number, end: number | undefined): RewardRange {
    if (end === undefined) return { kind: "from", min: start };
    return start === 0
        ? { kind: "below", max: end }
        : { kind: "between", min: start, max: end };
}

/**
 * Lines up rewards that may bracket the basket differently into one table:
 * a row per span between every tier boundary at or above the minimum purchase.
 */
export function buildRewardTable(
    rewards: EstimatedReward[],
    minPurchase: number | undefined
): RewardTableRow[] {
    const tiered = rewards.filter(isTiered);
    if (tiered.length === 0) {
        return [
            {
                range: { kind: "every" },
                cells: rewards.map((reward) => cellAt(reward, 0)),
            },
        ];
    }

    // The minimum purchase is a basket amount: it only bounds tiers on the basket.
    const onBasket = tiered.every(
        (reward) => reward.tierField === "purchase.amount"
    );
    const floor = onBasket ? (minPurchase ?? 0) : 0;
    const breakpoints = [
        ...new Set([
            floor,
            ...tiered.flatMap(({ tiers }) =>
                tiers.flatMap(({ minValue, maxValue }) =>
                    maxValue == null ? [minValue] : [minValue, maxValue]
                )
            ),
        ]),
    ]
        .filter((value) => value >= floor)
        .sort((a, b) => a - b);

    return breakpoints.flatMap((start, index) => {
        if (tiered.every((reward) => !cellAt(reward, start))) return [];
        return [
            {
                range: rangeOf(start, breakpoints[index + 1]),
                cells: rewards.map((reward) => cellAt(reward, start)),
            },
        ];
    });
}

export type PlanAudience = "referrer" | "referee";

export type PlanTableRow = {
    from: number;
    to: number;
    cells: (RewardCell | undefined)[];
};

/** A row per plan step range that pays one of `audiences`; a plan step is never tiered. */
export function buildPlanTable(
    subscription: SubscriptionRewards,
    audiences: PlanAudience[]
): PlanTableRow[] {
    return subscription.steps.flatMap(({ from, to, ...rewards }) => {
        const cells = audiences.map((audience) => {
            const reward = rewards[audience];
            return reward && !isTiered(reward) ? flatCell(reward) : undefined;
        });
        return cells.some((cell) => cell !== undefined)
            ? [{ from, to, cells }]
            : [];
    });
}
