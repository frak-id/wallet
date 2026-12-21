import type { HistoryGroup, RewardHistoryItem } from "@frak-labs/wallet-shared";
import { earnedEur } from "./rewardPlan";

type HistoryStats = {
    /** Number of referral-type interactions (shared links + referrals) */
    totalShares: number;
    /** Number of purchase-type interactions */
    totalPurchases: number;
    /** Total EUR earnings across all items; a plan counts only its earned steps */
    totalEarningsEur: number;
};

/**
 * Compute aggregate stats from a list of reward history items
 */
export function computeHistoryStats(items: RewardHistoryItem[]): HistoryStats {
    let totalShares = 0;
    let totalPurchases = 0;
    let totalEarningsEur = 0;

    for (const item of items) {
        totalEarningsEur += earnedEur(item);

        if (
            item.trigger === "referral" ||
            item.trigger === "create_referral_link"
        ) {
            totalShares++;
        } else if (item.trigger === "purchase") {
            totalPurchases++;
        }
    }

    return { totalShares, totalPurchases, totalEarningsEur };
}

/**
 * Compute per-day EUR totals from a grouped history
 */
export function computeDayTotals<
    T extends Pick<RewardHistoryItem, "amount" | "plan">,
>(group: HistoryGroup<T>): Record<string, number> {
    const totals: Record<string, number> = {};

    for (const [day, items] of Object.entries(group)) {
        totals[day] = items.reduce((sum, item) => sum + earnedEur(item), 0);
    }

    return totals;
}
