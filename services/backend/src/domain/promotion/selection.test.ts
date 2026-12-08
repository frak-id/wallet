import { describe, expect, it } from "vitest";
import type { PromotionSelect } from "./db/schema";
import {
    boostsRecipient,
    promotionStatus,
    selectPromotion,
    toRewardPromotion,
} from "./selection";

const START = new Date("2026-12-10T00:00:00Z");
const END = new Date("2026-12-24T00:00:00Z");
const DURING = new Date("2026-12-15T12:00:00Z");

const promotion = (over: Partial<PromotionSelect> = {}): PromotionSelect => ({
    id: "promo-1",
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchantIds: null,
    startsAt: START,
    endsAt: END,
    budget: 1000,
    budgetUsed: 0,
    disabledAt: null,
    createdBy: null,
    createdAt: START,
    updatedAt: START,
    ...over,
});

describe("promotionStatus", () => {
    it.each([
        [new Date("2026-12-09T23:59:59Z"), "scheduled"],
        [START, "live"],
        [DURING, "live"],
        [END, "ended"],
    ] as const)("at %s is %s", (at, status) => {
        expect(promotionStatus(promotion(), at)).toBe(status);
    });

    it("is exhausted once the budget is spent", () => {
        expect(promotionStatus(promotion({ budgetUsed: 1000 }), DURING)).toBe(
            "exhausted"
        );
    });

    it("is disabled whatever the window", () => {
        expect(promotionStatus(promotion({ disabledAt: START }), DURING)).toBe(
            "disabled"
        );
    });
});

describe("selectPromotion", () => {
    const listed = { merchantId: "brand-1", explorerListed: true };
    const unlisted = { merchantId: "brand-1", explorerListed: false };

    it("targets every explorer brand without a merchant list", () => {
        expect(selectPromotion([promotion()], listed, DURING)?.id).toBe(
            "promo-1"
        );
        expect(selectPromotion([promotion()], unlisted, DURING)).toBeNull();
    });

    it("targets listed brands only, explorer or not", () => {
        const scoped = promotion({ merchantIds: ["brand-1"] });
        expect(selectPromotion([scoped], unlisted, DURING)?.id).toBe("promo-1");
        expect(
            selectPromotion(
                [scoped],
                { merchantId: "brand-2", explorerListed: true },
                DURING
            )
        ).toBeNull();
    });

    it("keeps the highest multiplier when promotions overlap", () => {
        const picked = selectPromotion(
            [
                promotion({ id: "x2" }),
                promotion({ id: "x3", multiplier: 3 }),
                promotion({ id: "x1.5", multiplier: 1.5 }),
            ],
            listed,
            DURING
        );
        expect(picked?.id).toBe("x3");
    });

    it("breaks a multiplier tie in favour of the oldest promotion", () => {
        const older = promotion({ id: "older", createdAt: new Date(0) });
        const newer = promotion({ id: "newer" });
        expect(selectPromotion([newer, older], listed, DURING)?.id).toBe(
            "older"
        );
        expect(selectPromotion([older, newer], listed, DURING)?.id).toBe(
            "older"
        );
    });

    it("skips a promotion that is not live at the interaction time", () => {
        expect(
            selectPromotion(
                [
                    promotion({ budgetUsed: 1000 }),
                    promotion({ disabledAt: START }),
                ],
                listed,
                DURING
            )
        ).toBeNull();
        expect(selectPromotion([promotion()], listed, END)).toBeNull();
    });
});

describe("boostsRecipient", () => {
    it("never boosts a recipient outside the promotion", () => {
        const refereeOnly = promotion({ recipients: ["referee"] });
        expect(boostsRecipient(refereeOnly, "referee")).toBe(true);
        expect(boostsRecipient(refereeOnly, "referrer")).toBe(false);
        expect(boostsRecipient(promotion(), "winner")).toBe(false);
    });
});

describe("toRewardPromotion", () => {
    it("exposes the client contract only", () => {
        expect(toRewardPromotion(promotion())).toEqual({
            code: "CHRISTMAS_26",
            name: "Christmas",
            multiplier: 2,
            recipients: ["referrer", "referee", "welcome_bonus"],
            startsAt: START.toISOString(),
            endsAt: END.toISOString(),
        });
    });
});
