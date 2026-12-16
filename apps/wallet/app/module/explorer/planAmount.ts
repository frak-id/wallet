import type { TFunction } from "i18next";

export type PlanWording = {
    /** The figure comes from a subscription plan: its copy says so. */
    isPlan?: boolean;
    /** The figure is a plan ceiling. */
    upTo?: boolean;
    /** The figure is a plan floor, more follows. */
    from?: boolean;
    /** The figure is a share of each payment, not a money amount. */
    percent?: boolean;
};

/** Prefixes `amount` with "up to" or "from" when the plan figure is one; `inline` lowercases it for mid-sentence use. */
export function planAmount(
    t: TFunction,
    amount: string,
    { upTo, from }: PlanWording,
    inline = false
): string {
    if (upTo) {
        return t(
            inline ? "explorer.detail.upToInline" : "explorer.detail.upTo",
            { amount }
        );
    }
    if (from) {
        return t(
            inline ? "explorer.detail.fromInline" : "explorer.detail.from",
            { amount }
        );
    }
    return amount;
}
