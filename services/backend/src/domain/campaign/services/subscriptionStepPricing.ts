import { roundAmount } from "../../../utils/numeric";
import { subscriptionStepBy } from "../schemas";
import type { PercentageRewardDefinition, SubscriptionRule } from "../types";

/** What a plan step is priced on: the checkout cycle, or the plan's own step size. */
export type StepBasis = "checkout" | "step";

export function stepBasis(
    step: number,
    subscription: SubscriptionRule
): StepBasis {
    return step === 1 || subscriptionStepBy({ subscription }) === "cycle"
        ? "checkout"
        : "step";
}

/** A percentage of `stepAmount` (reward-token units), min then max applied. */
export function percentageOfStepAmount(
    reward: PercentageRewardDefinition,
    stepAmount: number
): number {
    let amount = (stepAmount * reward.percent) / 100;
    if (reward.minAmount !== undefined)
        amount = Math.max(amount, reward.minAmount);
    if (reward.maxAmount !== undefined)
        amount = Math.min(amount, reward.maxAmount);
    return roundAmount(amount);
}
