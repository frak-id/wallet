import { describe, expect, it, vi } from "vitest";
import type { BudgetConfig, BudgetUsed, RewardDefinition } from "../schemas";
import {
    CampaignRuleRepository,
    hasRemainingBudget,
    processBudgetRestore,
} from "./CampaignRuleRepository";

const fixed = (amount: number): RewardDefinition => ({
    recipient: "referee",
    type: "token",
    amountType: "fixed",
    amount,
});
const cap: BudgetConfig = [
    { label: "total", durationInSeconds: null, amount: 10 },
];
const campaignWith = (
    rewards: RewardDefinition[],
    budgetConfig: BudgetConfig | null,
    used: number
): Parameters<typeof hasRemainingBudget>[0] => ({
    rule: { trigger: "game_join", conditions: [], rewards },
    budgetConfig,
    budgetUsed: { total: { used } },
});

describe("hasRemainingBudget", () => {
    it.each([
        { name: "without a budget", config: null, used: 0, room: true },
        { name: "at an exact fit", config: cap, used: 9, room: true },
        { name: "one payout short", config: cap, used: 9.5, room: false },
    ])("reports room $room $name", ({ config, used, room }) => {
        expect(hasRemainingBudget(campaignWith([fixed(1)], config, used))).toBe(
            room
        );
    });

    it("prices only the fixed rewards", () => {
        const percentage: RewardDefinition = {
            recipient: "referrer",
            type: "token",
            amountType: "percentage",
            percent: 50,
            percentOf: "purchase_amount",
        };
        const campaign = campaignWith([fixed(2), percentage, fixed(3)], cap, 6);

        expect(hasRemainingBudget(campaign)).toBe(false);
    });
});

describe("CampaignRuleRepository.restoreBudgetsBatch", () => {
    const createdAt = new Date("2026-12-01T10:00:00Z");

    it("groups rewards by campaign and forwards a single restoreBudget call per campaign", async () => {
        const repo = new CampaignRuleRepository();
        const restoreSpy = vi
            .spyOn(repo, "restoreBudget")
            .mockResolvedValue(undefined);

        const restored = await repo.restoreBudgetsBatch([
            { campaignRuleId: "campaign-1", amount: "100", createdAt },
            { campaignRuleId: "campaign-1", amount: "25.5", createdAt },
            { campaignRuleId: "campaign-2", amount: "10", createdAt },
        ]);

        expect(restored).toEqual({ "campaign-1": 125.5, "campaign-2": 10 });
        expect(restoreSpy).toHaveBeenCalledTimes(2);
        expect(restoreSpy).toHaveBeenCalledWith("campaign-1", [
            { amount: 100, reservedAt: createdAt },
            { amount: 25.5, reservedAt: createdAt },
        ]);
        expect(restoreSpy).toHaveBeenCalledWith("campaign-2", [
            { amount: 10, reservedAt: createdAt },
        ]);
    });

    it("ignores rewards without a campaignRuleId (legacy data)", async () => {
        const repo = new CampaignRuleRepository();
        const restoreSpy = vi
            .spyOn(repo, "restoreBudget")
            .mockResolvedValue(undefined);

        const restored = await repo.restoreBudgetsBatch([
            { campaignRuleId: null, amount: "999", createdAt },
            { campaignRuleId: "campaign-1", amount: "1", createdAt },
        ]);

        expect(restored).toEqual({ "campaign-1": 1 });
        expect(restoreSpy).toHaveBeenCalledTimes(1);
    });

    it("returns an empty record when given no rewards", async () => {
        const repo = new CampaignRuleRepository();
        const restoreSpy = vi
            .spyOn(repo, "restoreBudget")
            .mockResolvedValue(undefined);

        const restored = await repo.restoreBudgetsBatch([]);

        expect(restored).toEqual({});
        expect(restoreSpy).not.toHaveBeenCalled();
    });
});

describe("processBudgetRestore", () => {
    const lifetimeBudget: BudgetConfig = [
        { label: "total", durationInSeconds: null, amount: 1000 },
    ];

    it("subtracts the amount from a non-windowed budget", () => {
        const used: BudgetUsed = { total: { used: 250 } };

        const result = processBudgetRestore(lifetimeBudget, used, [
            { amount: 100 },
        ]);

        expect(result.total.used).toBe(150);
        expect(result.total.resetAt).toBeUndefined();
    });

    it("never drives usage below zero", () => {
        const used: BudgetUsed = { total: { used: 40 } };

        const result = processBudgetRestore(lifetimeBudget, used, [
            { amount: 100 },
        ]);

        expect(result.total.used).toBe(0);
    });

    it("subtracts within a still-current window and keeps resetAt", () => {
        const resetAt = new Date(Date.now() + 60_000).toISOString();
        const config: BudgetConfig = [
            { label: "daily", durationInSeconds: 86_400, amount: 500 },
        ];
        const used: BudgetUsed = { daily: { used: 200, resetAt } };

        const result = processBudgetRestore(config, used, [{ amount: 50 }]);

        expect(result.daily.used).toBe(150);
        expect(result.daily.resetAt).toBe(resetAt);
    });

    it("resets an elapsed window to zero instead of deducting from the fresh window", () => {
        const past = new Date(Date.now() - 60_000).toISOString();
        const config: BudgetConfig = [
            { label: "daily", durationInSeconds: 86_400, amount: 500 },
        ];
        const used: BudgetUsed = { daily: { used: 30, resetAt: past } };

        const result = processBudgetRestore(config, used, [{ amount: 100 }]);

        expect(result.daily.used).toBe(0);
        expect(result.daily.resetAt).toBeDefined();
        expect(
            new Date(result.daily.resetAt as string).getTime()
        ).toBeGreaterThan(Date.now());
    });

    describe("an amount reserved before the running window", () => {
        const DAY_MS = 86_400_000;
        const config: BudgetConfig = [
            { label: "daily", durationInSeconds: 86_400, amount: 100 },
        ];
        const resetAt = new Date(Date.now() + DAY_MS / 2).toISOString();
        const windowStart = Date.parse(resetAt) - DAY_MS;
        const used: BudgetUsed = { daily: { used: 90, resetAt } };

        it("is not taken back from the running window", () => {
            const result = processBudgetRestore(config, used, [
                { amount: 80, reservedAt: new Date(windowStart - 1) },
            ]);

            expect(result.daily).toEqual({ used: 90, resetAt });
        });

        it("leaves the amounts of the running window to be taken back", () => {
            const result = processBudgetRestore(config, used, [
                { amount: 80, reservedAt: new Date(windowStart - DAY_MS) },
                { amount: 30, reservedAt: new Date(windowStart) },
                { amount: 5 },
            ]);

            expect(result.daily.used).toBe(55);
        });

        it("is still taken back from a budget with no window", () => {
            const result = processBudgetRestore(
                lifetimeBudget,
                { total: { used: 250 } },
                [{ amount: 80, reservedAt: new Date(0) }]
            );

            expect(result.total.used).toBe(170);
        });
    });

    it("ignores budgets that have no recorded usage", () => {
        const result = processBudgetRestore(lifetimeBudget, {}, [
            { amount: 100 },
        ]);

        expect(result.total).toBeUndefined();
    });

    it("does not mutate the input usage object", () => {
        const used: BudgetUsed = { total: { used: 250 } };

        processBudgetRestore(lifetimeBudget, used, [{ amount: 100 }]);

        expect(used.total.used).toBe(250);
    });
});
