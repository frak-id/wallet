import type { RewardPromotion } from "@frak-labs/core-sdk";
import { describe, expect, it } from "vitest";
import { promotionNotice } from "./promotion";
import type { PromotionOffer } from "./promotionOffer";

const christmas: RewardPromotion = {
    code: "CHRISTMAS_26",
    name: "Christmas 2026",
    multiplier: 2,
    recipients: ["referrer", "referee"],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
    regular: {},
};

function offer(overrides: Partial<PromotionOffer> = {}): PromotionOffer {
    return {
        promotion: christmas,
        amount: "36 €",
        regular: "18 €",
        isTiered: false,
        ...overrides,
    };
}

describe("promotionNotice", () => {
    it("explains a doubled reward with the brand's own amount and the last day", () => {
        expect(promotionNotice(offer(), "fr")).toEqual({
            title: "Offre spéciale Noël",
            text: "Frak double vos gains\u00a0: 36 € au lieu de 18 €, jusqu'au 31 décembre.",
        });
    });

    it("says 'up to' for a tiered reward", () => {
        expect(promotionNotice(offer({ isTiered: true }), "en").text).toBe(
            "Frak doubles your rewards: up to 36 € instead of 18 €, until December 31."
        );
    });

    it("gives any other code the generic title and never the internal name", () => {
        const notice = promotionNotice(
            offer({ promotion: { ...christmas, code: "SPRING_27" } }),
            "en"
        );
        expect(notice.title).toBe("Special offer");
        expect(JSON.stringify(notice)).not.toContain("Christmas 2026");
    });

    it("names the multiplier of a promotion that does not double", () => {
        const notice = promotionNotice(
            offer({
                promotion: { ...christmas, multiplier: 1.5 },
                amount: "27 €",
            }),
            "fr"
        );
        expect(notice.text).toBe(
            "Frak multiplie vos gains par 1,5\u00a0: 27 € au lieu de 18 €, jusqu'au 31 décembre."
        );
    });
});
