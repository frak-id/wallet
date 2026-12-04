import { pickFlatBasket } from "@frak-labs/core-sdk/rewards";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CampaignRuleDefinition } from "../domain/campaign/schemas";
import type { PricingRepository } from "../infrastructure/pricing/PricingRepository";
import { ExplorerOrchestrator, planEurValue } from "./ExplorerOrchestrator";

const { queryExplorerCardViews } = vi.hoisted(() => ({
    queryExplorerCardViews: vi.fn<() => Promise<Map<string, number> | null>>(),
}));

vi.mock("../infrastructure/integrations/posthog/endpoints", () => ({
    queryExplorerCardViews,
}));
vi.mock("../infrastructure/persistence/postgres", () => ({ db: {} }));

const MINUTE_MS = 60_000;

describe("ExplorerOrchestrator.getViewsByMerchant", () => {
    let now = 0;

    beforeEach(() => {
        now = 1_000_000;
        vi.spyOn(performance, "now").mockImplementation(() => now);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        queryExplorerCardViews.mockReset();
    });

    // lru-cache memoises `performance.now()` until its own 1 ms timer fires.
    async function advance(ms: number) {
        now += ms;
        await new Promise((resolve) => setTimeout(resolve, 2));
    }

    function makeOrchestrator() {
        return new ExplorerOrchestrator({} as PricingRepository);
    }

    // The cache sits behind a private method that queryMerchants awaits.
    function viewsOf(orchestrator: ExplorerOrchestrator) {
        return (
            orchestrator as unknown as {
                getViewsByMerchant(): Promise<Map<string, number>>;
            }
        ).getViewsByMerchant();
    }

    it("caches a successful run for two hours", async () => {
        queryExplorerCardViews.mockResolvedValue(new Map([["m1", 3]]));
        const orchestrator = makeOrchestrator();

        await viewsOf(orchestrator);
        await advance(119 * MINUTE_MS);
        const views = await viewsOf(orchestrator);

        expect(Object.fromEntries(views)).toEqual({ m1: 3 });
        expect(queryExplorerCardViews).toHaveBeenCalledTimes(1);
    });

    it("keeps the last good map on failure and retries after 5 minutes", async () => {
        queryExplorerCardViews
            .mockResolvedValueOnce(new Map([["m1", 3]]))
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(new Map([["m1", 4]]));
        const orchestrator = makeOrchestrator();

        await viewsOf(orchestrator);
        await advance(121 * MINUTE_MS);
        const stale = await viewsOf(orchestrator);
        await advance(4 * MINUTE_MS);
        const stillStale = await viewsOf(orchestrator);
        await advance(2 * MINUTE_MS);
        const fresh = await viewsOf(orchestrator);

        expect(Object.fromEntries(stale)).toEqual({ m1: 3 });
        expect(stillStale).toBe(stale);
        expect(Object.fromEntries(fresh)).toEqual({ m1: 4 });
        expect(queryExplorerCardViews).toHaveBeenCalledTimes(3);
    });

    it("caches an empty map for 5 minutes when the first run fails", async () => {
        queryExplorerCardViews
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(new Map([["m1", 1]]));
        const orchestrator = makeOrchestrator();

        const empty = await viewsOf(orchestrator);
        await advance(6 * MINUTE_MS);
        const views = await viewsOf(orchestrator);

        expect(empty.size).toBe(0);
        expect(Object.fromEntries(views)).toEqual({ m1: 1 });
    });

    it("shares one PostHog run between concurrent cache misses", async () => {
        queryExplorerCardViews.mockResolvedValue(new Map([["m1", 3]]));
        const orchestrator = makeOrchestrator();

        const [first, second] = await Promise.all([
            viewsOf(orchestrator),
            viewsOf(orchestrator),
        ]);

        expect(second).toBe(first);
        expect(queryExplorerCardViews).toHaveBeenCalledTimes(1);
    });

    it("caches a successful empty result like any other", async () => {
        queryExplorerCardViews.mockResolvedValue(new Map());
        const orchestrator = makeOrchestrator();

        await viewsOf(orchestrator);
        await advance(30 * MINUTE_MS);
        await viewsOf(orchestrator);

        expect(queryExplorerCardViews).toHaveBeenCalledTimes(1);
    });
});

const token = "0x0000000000000000000000000000000000000001";
const prices = new Map([[token, { eur: 2, usd: 2, gbp: 2 }]]);

const rule = (
    rewards: CampaignRuleDefinition["rewards"],
    subscription: CampaignRuleDefinition["subscription"]
): CampaignRuleDefinition => ({
    trigger: "purchase",
    conditions: [],
    subscription,
    rewards,
});

describe("planEurValue", () => {
    it("adds every step of every range for the best-paid side", () => {
        const value = planEurValue(
            rule(
                [
                    {
                        recipient: "referrer",
                        type: "token",
                        amountType: "fixed",
                        amount: 10,
                        cycles: { from: 1, to: 1 },
                    },
                    {
                        recipient: "referrer",
                        type: "token",
                        amountType: "fixed",
                        amount: 5,
                        cycles: { from: 2, to: 5 },
                    },
                    {
                        recipient: "referee",
                        type: "token",
                        amountType: "fixed",
                        amount: 1,
                        cycles: { from: 1, to: 5 },
                    },
                ],
                { inactivityDays: 45 }
            ),
            token,
            prices,
            undefined
        );

        expect(value).toBe((10 + 5 * 4) * 2);
    });

    it("values the later steps of a percentage on the step amount of an amount plan, priced in euros", () => {
        const value = planEurValue(
            rule(
                [
                    {
                        recipient: "referrer",
                        type: "token",
                        amountType: "percentage",
                        percent: 10,
                        percentOf: "purchase_amount",
                        cycles: { from: 1, to: 3 },
                    },
                ],
                { stepBy: "amount", stepAmount: 40 }
            ),
            token,
            prices,
            undefined
        );

        expect(value).toBeCloseTo(
            0.1 * pickFlatBasket(undefined) + 2 * (0.1 * 40 * 2)
        );
    });
});
