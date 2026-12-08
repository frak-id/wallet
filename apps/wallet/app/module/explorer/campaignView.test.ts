import type {
    MerchantReward,
    RuleCondition,
    RuleConditions,
} from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { buildCampaignView } from "./campaignView";

const now = new Date("2026-01-01T00:00:00.000Z");

const referralCondition: RuleCondition = {
    field: "attribution.referrerIdentityGroupId",
    operator: "exists",
    value: true,
};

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
    test.for<[string, RuleConditions, boolean]>([
        ["a flat list requires a referrer", [referralCondition], true],
        [
            "an `all` group requires a referrer",
            { logic: "all", conditions: [referralCondition] },
            true,
        ],
        [
            "an `any` group only offers the referrer as one option",
            { logic: "any", conditions: [referralCondition] },
            false,
        ],
        ["there are no conditions", [], false],
    ])("isReferralOnly when %s", ([, conditions, expected]) => {
        const view = buildCampaignView([reward({ conditions })], "en", now);
        expect(view?.isReferralOnly).toBe(expected);
    });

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
