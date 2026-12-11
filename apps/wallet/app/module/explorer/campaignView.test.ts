import type { MerchantReward } from "@frak-labs/core-sdk";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { buildCampaignView, formatPromotionEnd } from "./campaignView";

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

describe("formatPromotionEnd", () => {
    test("reads the end day in Paris time on any device", () => {
        expect(formatPromotionEnd("2026-12-31T23:59:59+01:00", "fr")).toBe(
            "31 décembre"
        );
        expect(formatPromotionEnd("2026-12-31T23:30:00Z", "fr")).toBe(
            "1 janvier"
        );
    });
});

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
});
