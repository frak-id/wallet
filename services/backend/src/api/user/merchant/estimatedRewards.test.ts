import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@frak-labs/app-essentials", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    isRunningLocally: false,
}));

const getEstimatedRewards = vi.hoisted(() => vi.fn());
vi.mock("../../../domain/campaign/context", () => ({
    CampaignContext: {
        services: { estimatedReward: { getEstimatedRewards } },
    },
}));

import type { MerchantReward } from "@frak-labs/core-sdk";
import { userMerchantApi } from "./index";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";

const fixed = (eur: number) => ({
    payoutType: "fixed" as const,
    amount: { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur },
});

const oneShot: MerchantReward = {
    campaignId: "one-shot",
    name: "One shot",
    interactionTypeKey: "purchase",
    conditions: [],
    referrer: fixed(8),
};

const plan: MerchantReward = {
    campaignId: "plan",
    name: "Plan",
    interactionTypeKey: "purchase",
    conditions: [],
    referrer: fixed(10),
    subscription: {
        steps: [
            { from: 1, to: 1, referrer: fixed(10) },
            { from: 2, to: 5, referrer: fixed(5) },
        ],
        stepBy: "cycle",
    },
};

const uncappedPercent = {
    payoutType: "percentage" as const,
    percent: 20,
    percentOf: "purchase_amount" as const,
};

const mixedPlan: MerchantReward = {
    campaignId: "mixed-plan",
    name: "Mixed plan",
    interactionTypeKey: "purchase",
    conditions: [],
    referrer: fixed(10),
    subscription: {
        steps: [
            { from: 1, to: 1, referrer: fixed(10) },
            { from: 2, to: 5, referrer: uncappedPercent },
        ],
        stepBy: "cycle",
    },
};

async function bestFor(query: string) {
    const res = await userMerchantApi.handle(
        new Request(
            `http://localhost/merchant/estimated-rewards?merchantId=${MERCHANT_ID}&formatted=1&currency=eur${query}`
        )
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { best?: Record<string, unknown> };
    return body.best;
}

describe("estimated-rewards `best` with subscription plans", () => {
    beforeEach(() => {
        getEstimatedRewards.mockResolvedValue({ rewards: [plan, oneShot] });
    });

    it("leaves plans out of `best` unless the caller sends plans=1", async () => {
        const best = await bestFor("");

        expect(best?.formatted).toBe("8\u00a0€");
        expect(best?.upTo).toBeUndefined();
        expect(best?.subscription).toBeUndefined();
    });

    it("keeps the plans in `rewards` whatever the opt-in", async () => {
        const res = await userMerchantApi.handle(
            new Request(
                `http://localhost/merchant/estimated-rewards?merchantId=${MERCHANT_ID}&formatted=1`
            )
        );
        const body = (await res.json()) as { rewards: MerchantReward[] };

        expect(body.rewards.map((r) => r.campaignId)).toEqual([
            "plan",
            "one-shot",
        ]);
    });

    it("returns upTo and the plan on `best` with plans=1", async () => {
        const best = await bestFor("&plans=1");

        expect(best?.formatted).toBe("30\u00a0€");
        expect(best?.upTo).toBe(true);
        expect(best?.subscription).toEqual(plan.subscription);
    });

    it("returns the money floor as `from`, with the plan, for a plan without ceiling and plans=1", async () => {
        getEstimatedRewards.mockResolvedValue({ rewards: [mixedPlan] });

        const best = await bestFor("&plans=1");

        expect(best?.formatted).toBe("10\u00a0€");
        expect(best?.from).toBe(true);
        expect(best?.upTo).toBeUndefined();
        expect(best?.subscription).toEqual(mixedPlan.subscription);
    });

    it("leaves a plan without ceiling out of `best` without plans=1", async () => {
        getEstimatedRewards.mockResolvedValue({
            rewards: [mixedPlan, oneShot],
        });

        const best = await bestFor("");

        expect(best?.formatted).toBe("8\u00a0€");
        expect(best?.from).toBeUndefined();
        expect(best?.subscription).toBeUndefined();
    });

    it("returns no plan on `best` when a one-shot campaign wins with plans=1", async () => {
        getEstimatedRewards.mockResolvedValue({
            rewards: [{ ...plan, subscription: undefined }, oneShot],
        });

        const best = await bestFor("&plans=1");

        expect(best?.formatted).toBe("10\u00a0€");
        expect(best?.upTo).toBeUndefined();
        expect(best?.subscription).toBeUndefined();
    });

    it("rejects a plans value other than 1", async () => {
        const res = await userMerchantApi.handle(
            new Request(
                `http://localhost/merchant/estimated-rewards?merchantId=${MERCHANT_ID}&formatted=1&plans=true`
            )
        );

        expect(res.status).toBe(422);
    });
});
