import type {
    RewardHistoryItem,
    RewardPlan,
    RewardPlanStep,
} from "@frak-labs/wallet-shared";
import type { PendingReason } from "./pendingReason";

type PlanStepLabelKey =
    | "reward.plan.step.paid"
    | "reward.plan.step.paidOn"
    | "reward.plan.step.unlockingOn"
    | "reward.plan.step.unlockingSoon"
    | "reward.plan.step.upcoming"
    | "reward.plan.step.upcomingReferee"
    | "reward.plan.step.upcomingLater"
    | "reward.plan.step.upcomingLaterReferee"
    | "reward.plan.step.upcomingAmount"
    | "reward.plan.step.upcomingAmountReferee"
    | "reward.plan.step.upcomingDuration"
    | "reward.plan.step.expired";

export type PlanStepView = {
    step: number;
    status: RewardPlanStep["status"];
    eurAmount: number;
    estimated: boolean;
    labelKey: PlanStepLabelKey;
    date?: number;
    /** Days of subscription a duration step waits for. */
    days?: number;
};

/** Only amount and duration plans count rewards; anything else counts cycles. */
function isCountedByReward(plan: Pick<RewardPlan, "stepBy">): boolean {
    return plan.stepBy === "amount" || plan.stepBy === "duration";
}

/** A reward range that skips a payment leaves a hole in the step numbers. */
function hasGap(plan: Pick<RewardPlan, "steps">): boolean {
    return [...plan.steps]
        .sort((a, b) => a.step - b.step)
        .some(({ step }, index) => step !== index + 1);
}

/** A gapless cycle plan counts payments; the other plans count rewards. */
export function planProgressKey(
    plan: Pick<RewardPlan, "stepBy" | "steps">
): "reward.plan.progress" | "reward.plan.progressSteps" {
    return isCountedByReward(plan) || hasGap(plan)
        ? "reward.plan.progressSteps"
        : "reward.plan.progress";
}

export function planStepLabelKey(
    plan: Pick<RewardPlan, "stepBy" | "steps">
): "reward.plan.step.label" | "reward.plan.step.labelReward" {
    return isCountedByReward(plan) || hasGap(plan)
        ? "reward.plan.step.labelReward"
        : "reward.plan.step.label";
}

/** Prefixes an amount that is still priced on the checkout payment. */
export function approximately(amount: string, estimated: boolean): string {
    return estimated ? `\u2248\u00a0${amount}` : amount;
}

/** What an upcoming step waits for, never whether the subscription stopped. */
function upcomingLabel(
    step: RewardPlanStep,
    plan: Pick<RewardPlan, "stepBy" | "stepDays">,
    role: RewardHistoryItem["role"],
    isNextRenewal: boolean
): Pick<PlanStepView, "labelKey" | "days"> {
    const referee = role === "referee";
    if (plan.stepBy === "duration" && plan.stepDays) {
        return {
            labelKey: "reward.plan.step.upcomingDuration",
            days: (step.step - 1) * plan.stepDays,
        };
    }
    if (plan.stepBy === "amount") {
        return {
            labelKey: referee
                ? "reward.plan.step.upcomingAmountReferee"
                : "reward.plan.step.upcomingAmount",
        };
    }
    if (!isNextRenewal) {
        return {
            labelKey: referee
                ? "reward.plan.step.upcomingLaterReferee"
                : "reward.plan.step.upcomingLater",
        };
    }
    return {
        labelKey: referee
            ? "reward.plan.step.upcomingReferee"
            : "reward.plan.step.upcoming",
    };
}

/** The first upcoming step directly follows the previous row; a gap before it is no "next renewal". */
function nextRenewalStep(steps: RewardPlanStep[]): number | undefined {
    const index = steps.findIndex(({ status }) => status === "upcoming");
    const upcoming = steps[index];
    if (!upcoming) return undefined;
    const previous = steps[index - 1];
    return !previous || previous.step === upcoming.step - 1
        ? upcoming.step
        : undefined;
}

/** Only an unlock date still ahead is worth showing; past it, the step is about to land. */
function labelFor(
    step: RewardPlanStep,
    plan: Pick<RewardPlan, "stepBy" | "stepDays">,
    role: RewardHistoryItem["role"],
    now: number,
    isNextRenewal: boolean
): Pick<PlanStepView, "labelKey" | "date" | "days"> {
    switch (step.status) {
        case "paid":
            return step.settledAt
                ? { labelKey: "reward.plan.step.paidOn", date: step.settledAt }
                : { labelKey: "reward.plan.step.paid" };
        case "unlocking":
            return step.availableAt && step.availableAt > now
                ? {
                      labelKey: "reward.plan.step.unlockingOn",
                      date: step.availableAt,
                  }
                : { labelKey: "reward.plan.step.unlockingSoon" };
        case "upcoming":
            return upcomingLabel(step, plan, role, isNextRenewal);
        case "expired":
            return { labelKey: "reward.plan.step.expired" };
    }
}

export function planStepViews(
    plan: RewardPlan,
    role: RewardHistoryItem["role"],
    now = Date.now()
): PlanStepView[] {
    const steps = [...plan.steps].sort((a, b) => a.step - b.step);
    const nextRenewal = nextRenewalStep(steps);
    return steps.map((step) => ({
        step: step.step,
        status: step.status,
        eurAmount: step.amount.eurAmount,
        estimated: step.estimated,
        ...labelFor(step, plan, role, now, step.step === nextRenewal),
    }));
}

/** Only while a step is still to come: next to an expired step the notice would read as its reason. */
export function planStopsWithSubscription(
    plan: Pick<RewardPlan, "steps">
): boolean {
    return plan.steps.some(({ status }) => status === "upcoming");
}

function sumEur(steps: Pick<RewardPlanStep, "amount">[]): number {
    return steps.reduce((sum, { amount }) => sum + amount.eurAmount, 0);
}

/** Money a plan has actually earned: paid and unlocking steps, not the ones still to come. */
export function planEarnedEur(plan: Pick<RewardPlan, "steps">): number {
    return sumEur(
        plan.steps.filter(
            ({ status }) => status === "paid" || status === "unlocking"
        )
    );
}

/** Earned amount of a history row: a plan counts only its earned steps. */
export function earnedEur(
    item: Pick<RewardHistoryItem, "amount" | "plan">
): number {
    return item.plan ? planEarnedEur(item.plan) : item.amount.eurAmount;
}

/** The row amount: the plan total, or what was lost when every step expired. */
export function planDisplayEur(
    item: Pick<RewardHistoryItem, "amount" | "plan">
): number {
    const steps = item.plan?.steps ?? [];
    const allExpired =
        steps.length > 0 && steps.every(({ status }) => status === "expired");
    return allExpired ? sumEur(steps) : item.amount.eurAmount;
}

export type PlanRowStatus =
    | Exclude<PendingReason, { kind: "purchase" }>
    | { kind: "inProgress" }
    | { kind: "locked" };

/**
 * What a plan row waits for, read from its steps so it holds whatever
 * aggregate status the backend gave it; undefined once nothing is left to wait for.
 */
export function planRowStatus(
    plan: Pick<RewardPlan, "steps" | "stepsEarned">,
    now = Date.now()
): PlanRowStatus | undefined {
    const unlocking = plan.steps.filter(({ status }) => status === "unlocking");
    if (unlocking.length > 0) {
        const ahead = unlocking.flatMap(({ availableAt }) =>
            availableAt && availableAt > now ? [availableAt] : []
        );
        return ahead.length > 0
            ? { kind: "date", availableAt: Math.min(...ahead) }
            : { kind: "payout" };
    }
    if (plan.steps.some(({ status }) => status === "upcoming")) {
        return plan.stepsEarned > 0
            ? { kind: "inProgress" }
            : { kind: "locked" };
    }
    return undefined;
}
