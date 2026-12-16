import type {
    Currency,
    EstimatedReward,
    SubscriptionRewards,
    TokenAmountType,
} from "../types";
import { formatAmount } from "../utils/format/formatAmount";
import {
    formatAmountParts,
    percentAmountParts,
    type RewardAmountParts,
} from "../utils/format/formatAmountParts";
import { getCurrencyAmountKey } from "../utils/format/getCurrencyAmountKey";
import { getSupportedCurrency } from "../utils/format/getSupportedCurrency";
import { printsAsZeroMoney } from "./format";
import { getRewardRank, getRewardValue, maxRewardPercent } from "./value";

type Audience = "referrer" | "referee";

/** What a reward prints as: a share of each payment, or a money amount. */
function isPercentBased(reward: EstimatedReward, key: keyof TokenAmountType) {
    return (
        reward.payoutType === "percentage" ||
        (getRewardValue(reward, key) === 0 && maxRewardPercent(reward) > 0)
    );
}

/** A share of the payment with no money cap: it adds nothing to a money ceiling. */
function hasUncappedPercent(reward: EstimatedReward): boolean {
    switch (reward.payoutType) {
        case "percentage":
            return reward.maxAmount === undefined;
        case "tiered":
            return reward.tiers.some((tier) => "percent" in tier);
        case "fixed":
            return false;
    }
}

/** The audience's rewards across the plan, each with the number of steps it pays. */
function planRewards(
    subscription: SubscriptionRewards,
    audience: Audience
): { reward: EstimatedReward; times: number }[] {
    return subscription.steps.flatMap((range) => {
        const reward = range[audience];
        const times = range.to - range.from + 1;
        return reward && times > 0 ? [{ reward, times }] : [];
    });
}

/** Comparable value of a whole plan, so it ranks against one-shot rewards. */
export function getSubscriptionRank(
    subscription: SubscriptionRewards,
    audience: Audience,
    key: keyof TokenAmountType
): number {
    return planRewards(subscription, audience).reduce(
        (sum, { reward, times }) => sum + getRewardRank(reward, key) * times,
        0
    );
}

/** The reward a plan leads with: its first payment, else its first paid step. */
export function getLeadingReward(
    subscription: SubscriptionRewards,
    audience: Audience
): EstimatedReward | undefined {
    return planRewards(subscription, audience)[0]?.reward;
}

/** Every range pays a share of the payment, and steps follow the cycles. */
function isPercentPlan(
    subscription: SubscriptionRewards,
    rewards: ReturnType<typeof planRewards>,
    key: keyof TokenAmountType
) {
    const followsCycles =
        subscription.stepBy === undefined || subscription.stepBy === "cycle";
    return (
        followsCycles &&
        rewards.length > 0 &&
        rewards.every(({ reward }) => isPercentBased(reward, key))
    );
}

type PlanFigure = {
    /** Bare, locale-neutral amount (`"30 €"`) or percentage (`"20 %"`). */
    formatted: string;
    parts: RewardAmountParts;
};

/** A ceiling (`upTo`, reached only if every step is earned) or a money floor (`from`, more follows). */
type SubscriptionRewardDisplay = PlanFigure &
    ({ upTo: true; from?: undefined } | { from: true; upTo?: undefined });

/**
 * Display value of a whole plan: a percentage per payment when every range
 * pays a share of cycle payments, else the money total of all its steps, a
 * floor when an uncapped share comes on top. `undefined` when no money is promised.
 */
export function formatSubscriptionReward(
    subscription: SubscriptionRewards,
    audience: Audience,
    currency?: Currency
): SubscriptionRewardDisplay | undefined {
    const supportedCurrency = getSupportedCurrency(currency);
    const key = getCurrencyAmountKey(supportedCurrency);
    const rewards = planRewards(subscription, audience);

    if (isPercentPlan(subscription, rewards, key)) {
        const percent = Math.max(
            ...rewards.map(({ reward }) => maxRewardPercent(reward))
        );
        return percent > 0
            ? {
                  formatted: `${percent} %`,
                  parts: percentAmountParts(percent),
                  upTo: true,
              }
            : undefined;
    }

    const total = rewards.reduce(
        (sum, { reward, times }) => sum + getRewardValue(reward, key) * times,
        0
    );
    const parts = formatAmountParts(total, supportedCurrency);
    if (total <= 0 || printsAsZeroMoney(parts)) return undefined;

    const figure = {
        formatted: formatAmount(total, supportedCurrency),
        parts,
    };
    return rewards.some(({ reward }) => hasUncappedPercent(reward))
        ? { ...figure, from: true }
        : { ...figure, upTo: true };
}
