import type {
    EstimatedReward,
    MerchantReward,
    TokenAmountType,
} from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { buildCampaignView } from "./campaignView";
import { buildRewardOffer } from "./rewardOffer";

const now = new Date("2026-01-01T00:00:00.000Z");
const referralOnly = [
    {
        field: "attribution.referrerIdentityGroupId",
        operator: "exists",
        value: true,
    },
] as const;

function money(amount: number): TokenAmountType {
    return {
        amount,
        eurAmount: amount,
        usdAmount: amount,
        gbpAmount: amount,
    };
}

function fixed(amount: number): EstimatedReward {
    return { payoutType: "fixed", amount: money(amount) };
}

const tenPercent: EstimatedReward = {
    payoutType: "percentage",
    percent: 10,
    percentOf: "purchase_amount",
};

function view(overrides: Partial<MerchantReward> = {}) {
    return buildCampaignView(
        [
            {
                campaignId: "c1",
                name: "Campaign",
                interactionTypeKey: "purchase",
                conditions: [...referralOnly],
                referrer: fixed(5),
                referee: fixed(4),
                ...overrides,
            },
        ],
        "en",
        now
    );
}

const someone = { code: "ABCDEF" };
const friendReferred = {
    merchantReferrer: null,
    crossMerchantReferrer: someone,
    frakReferral: null,
};
const frak = {
    merchantReferrer: null,
    crossMerchantReferrer: null,
    frakReferral: { claimedMerchantIds: [] },
};
const frakClaimedHere = {
    ...frak,
    frakReferral: { claimedMerchantIds: ["m1"] },
};
const merchantFriend = { ...frak, merchantReferrer: someone };

describe("buildRewardOffer", () => {
    test("is empty without a campaign", () => {
        expect(buildRewardOffer(null, frak, "m1")).toEqual({});
    });

    test("always carries the per-referral amount", () => {
        expect(buildRewardOffer(view(), friendReferred, "m1").share).toEqual({
            amount: formatAmount(5),
        });
    });

    test.for([
        ["merchantReferrer", "a merchant-scoped friend link", merchantFriend],
        [
            "crossMerchantReferrer",
            "a cross-merchant friend link",
            friendReferred,
        ],
    ] as const)(
        "sources the cashback from a friend through %s (%s), without bonus",
        ([, , status]) => {
            const offer = buildRewardOffer(view(), status, "m1");
            expect(offer.purchase).toEqual({
                source: "friend",
                cashback: fixed(4),
                amount: formatAmount(4),
            });
        }
    );

    test.for([
        ["the Frak bonus is already claimed at this merchant", frakClaimedHere],
        ["the referral status is not loaded", undefined],
    ] as const)(
        "offers a standard cashback, without bonus, when %s",
        ([, status]) => {
            const offer = buildRewardOffer(view(), status, "m1");
            expect(offer.purchase).toEqual({
                source: "standard",
                cashback: fixed(4),
                amount: formatAmount(4),
            });
        }
    );

    test("adds the Frak welcome bonus and sums it into the first-purchase amount", () => {
        const offer = buildRewardOffer(view(), frak, "m1");
        expect(offer.purchase).toEqual({
            source: "welcome",
            cashback: fixed(4),
            welcomeBonus: fixed(5),
            amount: formatAmount(9),
        });
    });

    test("sums two percentages into one", () => {
        const offer = buildRewardOffer(
            view({
                referee: tenPercent,
                referrer: { ...tenPercent, percent: 5 },
            }),
            frak,
            "m1"
        );
        expect(offer.purchase?.source).toBe("welcome");
        expect(offer.purchase?.amount).toBe("15 %");
    });

    test("headlines the top tier plus the bonus for tiered cashback", () => {
        const offer = buildRewardOffer(
            view({
                referee: {
                    payoutType: "tiered",
                    tierField: "purchase.amount",
                    tiers: [
                        { minValue: 0, maxValue: 50, amount: money(2) },
                        { minValue: 50, amount: money(6) },
                    ],
                },
            }),
            frak,
            "m1"
        );
        expect(offer.purchase).toMatchObject({
            source: "welcome",
            amount: formatAmount(11),
        });
    });

    test("spells out both parts when they can't be summed", () => {
        const offer = buildRewardOffer(
            view({ referee: tenPercent }),
            frak,
            "m1"
        );
        expect(offer.purchase).toMatchObject({
            source: "welcome",
            amount: `10 % + ${formatAmount(5)}`,
        });
    });

    test("headlines the bonus alone when the campaign has no referee reward", () => {
        const offer = buildRewardOffer(
            view({ referee: undefined }),
            frak,
            "m1"
        );
        expect(offer.purchase).toEqual({
            source: "welcome",
            welcomeBonus: fixed(5),
            amount: formatAmount(5),
        });
    });

    test.for([
        ["the bonus is already claimed here", frakClaimedHere],
        ["a friend's link shadows Frak here", merchantFriend],
    ] as const)("drops the bonus but keeps cashback when %s", ([, status]) => {
        const offer = buildRewardOffer(view(), status, "m1");
        expect(offer.purchase?.source).not.toBe("welcome");
        expect(offer.purchase?.amount).toBe(formatAmount(4));
    });
});

describe("buildRewardOffer during a promotion", () => {
    const christmas = view({
        referrer: fixed(36),
        referee: fixed(10),
        promotion: {
            code: "CHRISTMAS_26",
            name: "Christmas 2026",
            multiplier: 2,
            recipients: ["referrer", "referee", "welcome_bonus"],
            startsAt: "2025-12-01T00:00:00+01:00",
            endsAt: "2026-12-31T23:59:59+01:00",
            regular: { referrer: fixed(18), referee: fixed(5) },
        },
    });

    test("offers the boosted amounts and the regular ones for the same user", () => {
        const offer = buildRewardOffer(christmas, frak, "m1");
        expect(offer.purchase?.amount).toBe(formatAmount(46));
        expect(offer.share?.amount).toBe(formatAmount(36));
        expect(offer.promotion?.regular.purchase?.amount).toBe(
            formatAmount(23)
        );
        expect(offer.promotion?.regular.share?.amount).toBe(formatAmount(18));
    });

    test("applies the same eligibility to the regular amounts", () => {
        const offer = buildRewardOffer(christmas, friendReferred, "m1");
        expect(offer.purchase?.amount).toBe(formatAmount(10));
        expect(offer.promotion?.regular.purchase?.amount).toBe(formatAmount(5));
    });

    test("has no promotion outside one", () => {
        expect(buildRewardOffer(view(), frak, "m1").promotion).toBeUndefined();
    });
});

describe("buildRewardOffer on a subscription campaign", () => {
    const subscription = {
        stepBy: "cycle" as const,
        steps: [
            { from: 1, to: 1, referrer: fixed(10), referee: fixed(4) },
            { from: 2, to: 24, referrer: fixed(5), referee: fixed(2) },
        ],
    };
    const offer = buildRewardOffer(
        view({ referrer: fixed(10), referee: fixed(4), subscription }),
        frak,
        "m1"
    );

    test("words the share and the cashback as plan ceilings", () => {
        expect(offer.share).toEqual({
            amount: formatAmount(125),
            isPlan: true,
            upTo: true,
        });
        expect(offer.purchase).toMatchObject({
            amount: formatAmount(50),
            isPlan: true,
            upTo: true,
        });
    });

    test("adds no welcome bonus to the cashback", () => {
        expect(offer.purchase?.source).toBe("standard");
    });

    test("words a plan with an uncapped share as a floor, never a ceiling", () => {
        const floorPlan = buildRewardOffer(
            view({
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
                            referrer: tenPercent,
                            referee: tenPercent,
                        },
                    ],
                },
            }),
            frak,
            "m1"
        );

        expect(floorPlan.share).toEqual({
            amount: formatAmount(10),
            isPlan: true,
            from: true,
        });
        expect(floorPlan.purchase).toMatchObject({
            amount: formatAmount(4),
            isPlan: true,
            from: true,
        });
        expect(floorPlan.purchase?.upTo).toBeUndefined();
    });

    test("words a percentage-only plan as a share of each payment", () => {
        const percentPlan = buildRewardOffer(
            view({
                subscription: {
                    stepBy: "cycle",
                    steps: [
                        {
                            from: 1,
                            to: 12,
                            referrer: tenPercent,
                            referee: tenPercent,
                        },
                    ],
                },
            }),
            frak,
            "m1"
        );

        expect(percentPlan.share).toEqual({
            amount: "10 %",
            isPlan: true,
            upTo: true,
            percent: true,
        });
        expect(percentPlan.purchase).toMatchObject({
            amount: "10 %",
            isPlan: true,
            upTo: true,
            percent: true,
        });
    });

    test("never says up to on a first-payment figure that is no ceiling", () => {
        const noFigure = buildRewardOffer(
            view({
                subscription: {
                    stepBy: "amount",
                    steps: [
                        {
                            from: 1,
                            to: 3,
                            referrer: tenPercent,
                            referee: tenPercent,
                        },
                    ],
                },
            }),
            frak,
            "m1"
        );

        expect(noFigure.share?.isPlan).toBe(true);
        expect(noFigure.share?.upTo).toBeUndefined();
        expect(noFigure.purchase?.isPlan).toBe(true);
        expect(noFigure.purchase?.upTo).toBeUndefined();
    });
});
