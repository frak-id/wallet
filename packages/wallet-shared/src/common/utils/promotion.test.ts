import { describe, expect, test } from "vitest";
import { formatPromotionEnd, isChristmasPromotion } from "./promotion";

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

describe("isChristmasPromotion", () => {
    test("matches every Christmas code and nothing else", () => {
        expect(isChristmasPromotion("CHRISTMAS_26")).toBe(true);
        expect(isChristmasPromotion("CHRISTMAS_27")).toBe(true);
        expect(isChristmasPromotion("SPRING_27")).toBe(false);
    });
});
