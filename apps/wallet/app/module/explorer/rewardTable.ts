import type { EstimatedReward, SubscriptionRewards } from "@frak-labs/core-sdk";
import { isMatchedItemsBasis } from "@frak-labs/core-sdk/rewards";

type TieredReward = Extract<EstimatedReward, { payoutType: "tiered" }>;
type RewardTier = TieredReward["tiers"][number];

export type RewardCell =
    | { kind: "amount"; eur: number }
    | { kind: "percent"; percent: number; matchedItems: boolean };

/** What a tier boundary counts: the basket, the eligible products' amount, or items. */
export type TierAxis = "basket" | "eligible" | "quantity";

export type RewardRange =
    | { kind: "every" }
    | { kind: "below"; max: number }
    | { kind: "between"; min: number; max: number }
    | { kind: "from"; min: number }
    /** Whole items, `last` included; no `last` means "or more". */
    | { kind: "items"; min: number; last?: number };

export type RewardTableRow = {
    range: RewardRange;
    cells: (RewardCell | undefined)[];
};

/** One table: the indexes of the rewards it shows, and its rows. */
export type RewardTableSection = {
    axis: TierAxis;
    columns: number[];
    rows: RewardTableRow[];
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

/** A reward without tiers goes with what its percentage is of; a fixed one, with the basket. */
function axisOf(reward: EstimatedReward): TierAxis {
    if (!isTiered(reward)) {
        return isMatchedItemsBasis(reward) ? "eligible" : "basket";
    }
    switch (reward.tierField) {
        case "purchase.matchedQuantity":
            return "quantity";
        case "purchase.matchedAmount":
            return "eligible";
        default:
            return "basket";
    }
}

/**
 * The backend pays a tier up to its max included, unless the reward's next tier
 * starts there and wins it: as whole items, each tier then ends before `max + 1`.
 */
function asWholeItems(reward: EstimatedReward): EstimatedReward {
    if (!isTiered(reward)) return reward;
    const starts = new Set(reward.tiers.map(({ minValue }) => minValue));
    return {
        ...reward,
        tiers: reward.tiers.map((tier) =>
            tier.maxValue == null || starts.has(tier.maxValue)
                ? tier
                : { ...tier, maxValue: tier.maxValue + 1 }
        ),
    };
}

function rangeOf(
    axis: TierAxis,
    start: number,
    end: number | undefined
): RewardRange {
    if (start === 0 && end === undefined) return { kind: "every" };
    if (axis === "quantity") {
        return end === undefined
            ? { kind: "items", min: start }
            : { kind: "items", min: start, last: end - 1 };
    }
    if (end === undefined) return { kind: "from", min: start };
    return start === 0
        ? { kind: "below", max: end }
        : { kind: "between", min: start, max: end };
}

/** A row per span between tier boundaries; a basket table starts at the minimum purchase. */
function tierRows(
    axis: TierAxis,
    shown: EstimatedReward[],
    minPurchase: number | undefined
): RewardTableRow[] {
    const rewards = axis === "quantity" ? shown.map(asWholeItems) : shown;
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
                range: rangeOf(axis, start, breakpoints[index + 1]),
                cells: rewards.map((reward) => cellAt(reward, start)),
            },
        ];
    });
}

/** Lines up rewards into one table per thing their tiers count, so euros and item counts never share an axis. */
export function buildRewardTables(
    rewards: EstimatedReward[],
    minPurchase: number | undefined
): RewardTableSection[] {
    const axes = [...new Set(rewards.map(axisOf))];
    return axes.map((axis) => {
        const columns = rewards.flatMap((reward, index) =>
            axisOf(reward) === axis ? [index] : []
        );
        const shown = columns.map((index) => rewards[index]);
        return { axis, columns, rows: tierRows(axis, shown, minPurchase) };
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
