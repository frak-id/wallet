import { log } from "@backend-infrastructure";
import { pickFlatBasket } from "@frak-labs/core-sdk/rewards";
import type { Address } from "viem";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
    CampaignRuleDefinition,
    RewardDefinition,
} from "../domain/campaign/schemas";
import type { MerchantRepository } from "../domain/merchant/repositories/MerchantRepository";
import type { MerchantResolveService } from "../domain/merchant/services/MerchantResolveService";
import type { PromotionSelect } from "../domain/promotion";
import type { PricingRepository } from "../infrastructure/pricing/PricingRepository";
import {
    ExplorerOrchestrator,
    explorerPromotion,
    maxRewardEurValue,
    planEurValue,
} from "./ExplorerOrchestrator";
import type { PromotionOrchestrator } from "./promotion";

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
        return new ExplorerOrchestrator(
            {} as PricingRepository,
            {} as PromotionOrchestrator,
            {} as MerchantRepository,
            {} as MerchantResolveService
        );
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

const EURE = "0x00000000000000000000000000000000000000e0" as Address;
const PRICES = new Map([[EURE, { eur: 1, usd: 1.1, gbp: 0.9 }]]);

const christmas = (over: Partial<PromotionSelect> = {}): PromotionSelect => ({
    id: "promo-1",
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchantIds: null,
    startsAt: new Date("2026-12-10T00:00:00Z"),
    endsAt: new Date("2026-12-24T00:00:00Z"),
    budget: 1000,
    budgetUsed: 0,
    disabledAt: null,
    createdBy: null,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...over,
});

const fixed = (
    recipient: "referrer" | "referee",
    amount: number
): RewardDefinition => ({
    recipient,
    type: "token",
    amountType: "fixed",
    amount,
});

describe("maxRewardEurValue", () => {
    const rewards = [fixed("referrer", 5), fixed("referee", 4)];

    it("boosts each side the promotion covers", () => {
        expect(
            maxRewardEurValue(rewards, EURE, PRICES, undefined, christmas())
        ).toBe(10);
        expect(
            maxRewardEurValue(
                rewards,
                EURE,
                PRICES,
                undefined,
                christmas({ recipients: ["referee"] })
            )
        ).toBe(8);
    });

    it("keeps the regular value without a promotion", () => {
        expect(maxRewardEurValue(rewards, EURE, PRICES, undefined)).toBe(5);
    });
});

describe("explorerPromotion", () => {
    it("exposes the regular reward next to the boosted one", () => {
        expect(
            explorerPromotion(christmas(), { boosted: 10, regular: 5 })
        ).toMatchObject({
            promotion: { code: "CHRISTMAS_26", regularReward: 5 },
        });
    });

    it("hides a promotion that does not raise the shown reward", () => {
        expect(
            explorerPromotion(christmas(), { boosted: 5, regular: 5 })
        ).toEqual({});
        expect(
            explorerPromotion(undefined, { boosted: 5, regular: 5 })
        ).toEqual({});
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

describe("ExplorerOrchestrator.setHidden", () => {
    function setup(updated: { id: string; domain: string } | null) {
        const merchants = {
            setExplorerHidden: vi.fn().mockResolvedValue(updated),
        };
        const merchantResolve = { invalidateForMerchant: vi.fn() };
        const orchestrator = new ExplorerOrchestrator(
            {} as PricingRepository,
            {} as PromotionOrchestrator,
            merchants as never,
            merchantResolve as never
        );
        const clear = vi.spyOn(orchestrator, "invalidateCache");
        return { orchestrator, merchants, merchantResolve, clear };
    }

    it("writes the flag, then clears the explorer cache and the merchant's resolve cache", async () => {
        const merchant = { id: "m-1", domain: "acme.com" };
        const { orchestrator, merchants, merchantResolve, clear } =
            setup(merchant);

        await orchestrator.setHidden("m-1", true, "admin@frak.id");

        expect(merchants.setExplorerHidden).toHaveBeenCalledWith("m-1", true);
        expect(clear).toHaveBeenCalled();
        expect(merchantResolve.invalidateForMerchant).toHaveBeenCalledWith(
            merchant
        );
    });

    it("logs who changed the visibility once the update succeeded", async () => {
        const { orchestrator } = setup({ id: "m-1", domain: "acme.com" });
        vi.mocked(log.info).mockClear();

        await orchestrator.setHidden("m-1", true, "admin@frak.id");

        expect(log.info).toHaveBeenCalledTimes(1);
        expect(log.info).toHaveBeenCalledWith(
            { merchantId: "m-1", hidden: true, actor: "admin@frak.id" },
            "merchant explorer visibility changed by admin"
        );
    });

    it("throws not found and clears nothing for an unknown merchant", async () => {
        const { orchestrator, merchantResolve, clear } = setup(null);

        await expect(
            orchestrator.setHidden("unknown", true, "admin@frak.id")
        ).rejects.toMatchObject({ status: 404 });

        expect(clear).not.toHaveBeenCalled();
        expect(merchantResolve.invalidateForMerchant).not.toHaveBeenCalled();
    });

    it("logs nothing for an unknown merchant", async () => {
        const { orchestrator } = setup(null);
        vi.mocked(log.info).mockClear();

        await expect(
            orchestrator.setHidden("unknown", true, "admin@frak.id")
        ).rejects.toMatchObject({ status: 404 });

        expect(log.info).not.toHaveBeenCalled();
    });
});

describe("ExplorerOrchestrator.updateExplorer", () => {
    function setup(updated: { id: string; domain: string } | null) {
        const merchants = {
            updateExplorer: vi.fn().mockResolvedValue(updated),
        };
        const merchantResolve = { invalidateForMerchant: vi.fn() };
        const orchestrator = new ExplorerOrchestrator(
            {} as PricingRepository,
            {} as PromotionOrchestrator,
            merchants as never,
            merchantResolve as never
        );
        const clear = vi.spyOn(orchestrator, "invalidateCache");
        return { orchestrator, merchants, merchantResolve, clear };
    }

    it("saves the change, then clears the explorer cache and the merchant's resolve cache", async () => {
        const merchant = { id: "m-1", domain: "acme.com" };
        const { orchestrator, merchants, merchantResolve, clear } =
            setup(merchant);

        const result = await orchestrator.updateExplorer("m-1", {
            enabled: true,
        });

        expect(merchants.updateExplorer).toHaveBeenCalledWith("m-1", {
            enabled: true,
        });
        expect(clear).toHaveBeenCalled();
        expect(merchantResolve.invalidateForMerchant).toHaveBeenCalledWith(
            merchant
        );
        expect(result).toBe(merchant);
    });

    it("leaves the resolve cache alone when no merchant was updated", async () => {
        const { orchestrator, merchantResolve, clear } = setup(null);

        await orchestrator.updateExplorer("unknown", { enabled: true });

        expect(clear).toHaveBeenCalled();
        expect(merchantResolve.invalidateForMerchant).not.toHaveBeenCalled();
    });
});
