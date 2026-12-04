import type { RewardHistoryItem } from "@frak-labs/wallet-shared";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { computeDayTotals, computeHistoryStats } from "./computeHistoryStats";
import { eur, makePlan, makeStep } from "./rewardPlan.fixtures";

function makeReward(
    overrides: Partial<RewardHistoryItem> = {}
): RewardHistoryItem {
    return {
        merchant: { name: "Frak", domain: "frak.id" },
        token: { symbol: "USDC", decimals: 6 },
        amount: { amount: 1, eurAmount: 1, usdAmount: 1, gbpAmount: 1 },
        status: "pending",
        role: "referee",
        trigger: "purchase",
        createdAt: 1_700_000_000_000,
        ...overrides,
    } as RewardHistoryItem;
}

describe("computeHistoryStats", () => {
    test("counts a welcome-bonus row as a purchase, not a share", () => {
        const stats = computeHistoryStats([
            makeReward({ role: "welcome_bonus", trigger: "purchase" }),
        ]);

        expect(stats.totalPurchases).toBe(1);
        expect(stats.totalShares).toBe(0);
    });

    test("sums the welcome-bonus amount into total earnings", () => {
        const stats = computeHistoryStats([
            makeReward({
                role: "welcome_bonus",
                amount: { amount: 5, eurAmount: 5, usdAmount: 5, gbpAmount: 5 },
            }),
        ]);

        expect(stats.totalEarningsEur).toBe(5);
    });
});

describe("plan earnings", () => {
    const plan = makePlan([
        makeStep(1, { status: "paid", amount: eur(5) }),
        makeStep(2, { status: "unlocking", amount: eur(3) }),
        makeStep(3, { amount: eur(10) }),
        makeStep(4, { status: "expired", amount: eur(7) }),
    ]);
    const planItem = makeReward({ amount: eur(18), plan });

    test("counts only the earned steps of a plan in total earnings", () => {
        const stats = computeHistoryStats([planItem, makeReward()]);

        expect(stats.totalEarningsEur).toBe(9);
    });

    test("counts only the earned steps of a plan in a day total", () => {
        const totals = computeDayTotals({
            Today: [planItem, makeReward()],
        });

        expect(totals).toEqual({ Today: 9 });
    });
});
