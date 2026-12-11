import type { TFunction } from "i18next";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import { promotionHeadline, promotionTitle } from "./promotionCopy";

const t = ((key: string, options?: Record<string, unknown>) =>
    options ? `${key}:${JSON.stringify(options)}` : key) as TFunction;

const christmas = {
    code: "CHRISTMAS_26",
    name: "Christmas 2026",
    multiplier: 2,
};

describe("promotionTitle", () => {
    test("uses the Christmas title for a Christmas code", () => {
        expect(promotionTitle(t, christmas)).toBe(
            "explorer.promotion.christmasTitle"
        );
    });

    test("uses the promotion's own name for any other code", () => {
        expect(
            promotionTitle(t, {
                ...christmas,
                code: "SPRING_27",
                name: "Printemps",
            })
        ).toBe("Printemps");
    });
});

describe("promotionHeadline", () => {
    test("says the earnings are doubled for a x2 promotion", () => {
        expect(promotionHeadline(t, christmas)).toBe(
            "explorer.promotion.doubled"
        );
    });

    test("names the multiplier for any other promotion", () => {
        expect(promotionHeadline(t, { ...christmas, multiplier: 3 })).toBe(
            'explorer.promotion.multiplied:{"multiplier":3}'
        );
    });
});
