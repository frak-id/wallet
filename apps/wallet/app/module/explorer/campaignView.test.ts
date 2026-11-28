import type { MerchantReward } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { buildCampaignView } from "./campaignView";

const now = new Date("2026-01-01T00:00:00.000Z");

function fixed(amount: number) {
    return {
        payoutType: "fixed" as const,
        amount: {
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        },
    };
}

function reward(overrides: Partial<MerchantReward> = {}): MerchantReward {
    return {
        campaignId: "c1",
        name: "Campaign",
        interactionTypeKey: "purchase",
        conditions: [],
        referrer: fixed(5),
        ...overrides,
    };
}

describe("buildCampaignView", () => {
    test("welcomeBonus is the displayed purchase campaign's referrer share", () => {
        const view = buildCampaignView([reward()], "en", now);
        expect(view?.welcomeBonus).toEqual(fixed(5));
    });

    test("welcomeBonus falls back to a purchase campaign when a signup one is displayed", () => {
        const view = buildCampaignView(
            [
                reward({
                    campaignId: "signup",
                    interactionTypeKey: "referral",
                    referrer: fixed(20),
                }),
                reward({ campaignId: "purchase", referrer: fixed(3) }),
            ],
            "en",
            now
        );
        expect(view?.referrer).toEqual(fixed(20));
        expect(view?.welcomeBonus).toEqual(fixed(3));
    });

    test("welcomeBonus is undefined without a purchase campaign", () => {
        const view = buildCampaignView(
            [reward({ interactionTypeKey: "referral" })],
            "en",
            now
        );
        expect(view?.welcomeBonus).toBeUndefined();
    });

    test("keeps the regular campaign beside the boosted one during a promotion", () => {
        const view = buildCampaignView(
            [
                reward({
                    referrer: fixed(36),
                    referee: fixed(10),
                    promotion: {
                        code: "CHRISTMAS_26",
                        name: "Christmas 2026",
                        multiplier: 2,
                        recipients: ["referrer", "referee"],
                        startsAt: "2025-12-01T00:00:00+01:00",
                        endsAt: "2026-12-31T23:59:59+01:00",
                        regular: { referrer: fixed(18), referee: fixed(5) },
                    },
                }),
            ],
            "fr",
            now
        );
        expect(view?.referrer).toEqual(fixed(36));
        expect(view?.promotion).toMatchObject({
            code: "CHRISTMAS_26",
            multiplier: 2,
            formattedEnd: "31 décembre",
        });
        expect(view?.promotion?.regular?.referrer).toEqual(fixed(18));
        expect(view?.promotion?.regular?.referee).toEqual(fixed(5));
        expect(view?.promotion?.regular?.promotion).toBeUndefined();
    });

    test("keeps a side the promotion does not boost", () => {
        const view = buildCampaignView(
            [
                reward({
                    referrer: fixed(36),
                    referee: fixed(5),
                    promotion: {
                        code: "CHRISTMAS_26",
                        name: "Christmas 2026",
                        multiplier: 2,
                        recipients: ["referrer"],
                        startsAt: "2025-12-01T00:00:00+01:00",
                        endsAt: "2026-12-31T23:59:59+01:00",
                        regular: { referrer: fixed(18) },
                    },
                }),
            ],
            "fr",
            now
        );
        expect(view?.promotion?.regular?.referee).toEqual(fixed(5));
    });

    test("has no promotion when the campaign carries none", () => {
        expect(
            buildCampaignView([reward()], "en", now)?.promotion
        ).toBeUndefined();
    });

    test("writes the end date as a day for the photo and as digits for the row", () => {
        const view = buildCampaignView(
            [reward({ expiresAt: "2026-01-24T12:00:00.000Z" })],
            "fr",
            now
        );
        expect(view?.formattedEndDay).toBe("sam. 24 janvier");
        expect(view?.formattedEndDate).toBe("24/01/2026");
    });

    describe("subscription campaign", () => {
        const plan = reward({
            campaignId: "plan",
            referrer: fixed(10),
            referee: fixed(4),
            subscription: {
                stepBy: "cycle",
                steps: [
                    {
                        from: 1,
                        to: 1,
                        referrer: fixed(10),
                        referee: fixed(4),
                    },
                    {
                        from: 2,
                        to: 24,
                        referrer: fixed(5),
                        referee: fixed(2),
                    },
                ],
            },
        });

        test("headlines the plan ceiling, not the first payment", () => {
            const view = buildCampaignView([plan], "en", now);

            expect(view?.headlineReferrerReward).toBe(formatAmount(125));
            expect(view?.isPlan).toBe(true);
            expect(view?.headlineUpTo).toBe(true);
            expect(view?.headlineFrom).toBe(false);
            expect(view?.headlinePercent).toBe(false);
            expect(view?.refereePlanReward).toBe(formatAmount(50));
            expect(view?.refereePlanUpTo).toBe(true);
            expect(view?.subscription).toEqual(plan.subscription);
        });

        test("headlines the money floor of a plan with an uncapped share, not a ceiling", () => {
            const percent = {
                payoutType: "percentage" as const,
                percent: 20,
                percentOf: "purchase_amount" as const,
            };
            const floorPlan = reward({
                campaignId: "floor",
                subscription: {
                    stepBy: "cycle",
                    steps: [
                        {
                            from: 1,
                            to: 1,
                            referrer: fixed(10),
                            referee: fixed(4),
                        },
                        {
                            from: 2,
                            to: 24,
                            referrer: percent,
                            referee: percent,
                        },
                    ],
                },
            });

            const view = buildCampaignView([floorPlan], "en", now);

            expect(view?.isPlan).toBe(true);
            expect(view?.headlineReferrerReward).toBe(formatAmount(10));
            expect(view?.headlineUpTo).toBe(false);
            expect(view?.headlineFrom).toBe(true);
            expect(view?.refereePlanReward).toBe(formatAmount(4));
            expect(view?.refereePlanUpTo).toBe(false);
            expect(view?.refereePlanFrom).toBe(true);
        });

        test("flags a percentage-only plan as a share of each payment", () => {
            const percent = {
                payoutType: "percentage" as const,
                percent: 20,
                percentOf: "purchase_amount" as const,
            };
            const percentPlan = reward({
                campaignId: "percent",
                subscription: {
                    stepBy: "cycle",
                    steps: [
                        {
                            from: 1,
                            to: 12,
                            referrer: percent,
                            referee: percent,
                        },
                    ],
                },
            });

            const view = buildCampaignView([percentPlan], "en", now);

            expect(view?.headlineReferrerReward).toBe("20 %");
            expect(view?.headlineUpTo).toBe(true);
            expect(view?.headlinePercent).toBe(true);
            expect(view?.refereePlanPercent).toBe(true);
        });

        test("keeps the exact reward of a one-shot campaign", () => {
            const view = buildCampaignView([reward()], "en", now);

            expect(view?.headlineReferrerReward).toBe(formatAmount(5));
            expect(view?.isPlan).toBe(false);
            expect(view?.headlineUpTo).toBe(false);
            expect(view?.headlineFrom).toBe(false);
            expect(view?.headlinePercent).toBe(false);
            expect(view?.refereePlanReward).toBeUndefined();
        });

        test("promises no welcome bonus on the displayed plan", () => {
            const view = buildCampaignView(
                [plan, reward({ campaignId: "one-shot", referrer: fixed(3) })],
                "en",
                now
            );

            expect(view?.subscription).toBeDefined();
            expect(view?.welcomeBonus).toBeUndefined();
        });

        test("takes the welcome bonus from a regular purchase campaign, never a plan", () => {
            const view = buildCampaignView(
                [
                    reward({
                        campaignId: "signup",
                        interactionTypeKey: "referral",
                        referrer: fixed(500),
                    }),
                    plan,
                    reward({ campaignId: "one-shot", referrer: fixed(3) }),
                ],
                "en",
                now
            );

            expect(view?.welcomeBonus).toEqual(fixed(3));
        });

        test("has no welcome bonus when plans are the only purchase campaigns", () => {
            const view = buildCampaignView(
                [
                    reward({
                        campaignId: "signup",
                        interactionTypeKey: "referral",
                        referrer: fixed(500),
                    }),
                    plan,
                ],
                "en",
                now
            );

            expect(view?.welcomeBonus).toBeUndefined();
        });
    });
});
