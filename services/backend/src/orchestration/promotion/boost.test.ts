import { describe, expect, it } from "vitest";
import type {
    EstimatedReward,
    EstimatedRewardItem,
} from "../../domain/campaign/schemas";
import type { PromotionSelect } from "../../domain/promotion";
import { applyPromotionToItem, boostEstimatedReward } from "./boost";

const amount = (value: number) => ({
    amount: value,
    eurAmount: value,
    usdAmount: value * 1.1,
    gbpAmount: value * 0.9,
});

const promotion = (over: Partial<PromotionSelect> = {}): PromotionSelect => ({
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

describe("boostEstimatedReward", () => {
    it("scales a fixed amount in every currency", () => {
        expect(
            boostEstimatedReward({ payoutType: "fixed", amount: amount(5) }, 2)
        ).toEqual({
            payoutType: "fixed",
            amount: { amount: 10, eurAmount: 10, usdAmount: 11, gbpAmount: 9 },
        });
    });

    it("scales a percentage and its caps", () => {
        expect(
            boostEstimatedReward(
                {
                    payoutType: "percentage",
                    percent: 5,
                    percentOf: "purchase_amount",
                    maxAmount: amount(20),
                },
                1.5
            )
        ).toEqual({
            payoutType: "percentage",
            percent: 7.5,
            percentOf: "purchase_amount",
            maxAmount: {
                amount: 30,
                eurAmount: 30,
                usdAmount: 33,
                gbpAmount: 27,
            },
            minAmount: undefined,
        });
    });

    it("scales both kinds of tiers", () => {
        const boosted = boostEstimatedReward(
            {
                payoutType: "tiered",
                tierField: "purchase.amount",
                tiers: [
                    { minValue: 0, maxValue: 50, amount: amount(2) },
                    { minValue: 50, percent: 3 },
                ],
            },
            2
        );
        expect(boosted).toEqual({
            payoutType: "tiered",
            tierField: "purchase.amount",
            tiers: [
                {
                    minValue: 0,
                    maxValue: 50,
                    amount: {
                        amount: 4,
                        eurAmount: 4,
                        usdAmount: 4.4,
                        gbpAmount: 3.6,
                    },
                },
                { minValue: 50, percent: 6 },
            ],
        });
    });
});

describe("applyPromotionToItem", () => {
    const referrer: EstimatedReward = {
        payoutType: "fixed",
        amount: amount(5),
    };
    const referee: EstimatedReward = { payoutType: "fixed", amount: amount(3) };
    const item = {
        campaignId: "campaign-1",
        name: "Purchase",
        interactionTypeKey: "purchase",
        referrer,
        referee,
        conditions: [],
    } satisfies EstimatedRewardItem;

    it("boosts both sides and keeps the regular rewards", () => {
        const boosted = applyPromotionToItem(item, promotion());
        expect(boosted.referrer).toEqual(boostEstimatedReward(referrer, 2));
        expect(boosted.referee).toEqual(boostEstimatedReward(referee, 2));
        expect(boosted.promotion).toMatchObject({
            code: "CHRISTMAS_26",
            multiplier: 2,
            regular: { referrer, referee },
        });
    });

    it("leaves a side the promotion does not cover untouched", () => {
        const boosted = applyPromotionToItem(
            item,
            promotion({ recipients: ["referee"] })
        );
        expect(boosted.referrer).toBe(referrer);
        expect(boosted.referee).toEqual(boostEstimatedReward(referee, 2));
        expect(boosted.promotion?.regular).toEqual({ referee });
    });

    it("leaves a subscription plan unboosted, since no boost pays its steps", () => {
        const plan = {
            ...item,
            subscription: {
                steps: [{ from: 1, to: 3, referrer, referee }],
                stepBy: "cycle" as const,
            },
        };
        expect(applyPromotionToItem(plan, promotion())).toBe(plan);
    });

    it("leaves an item with no boosted side without a promotion", () => {
        expect(
            applyPromotionToItem(
                { ...item, referee: undefined },
                promotion({ recipients: ["referee", "welcome_bonus"] })
            )
        ).toEqual({ ...item, referee: undefined });
    });
});
