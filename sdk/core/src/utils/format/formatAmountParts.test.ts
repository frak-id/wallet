import { describe, expect, it } from "vitest";
import { formatAmount } from "./formatAmount";
import { formatAmountParts, percentAmountParts } from "./formatAmountParts";

describe("formatAmountParts", () => {
    it("splits a whole EUR amount with zero cents", () => {
        expect(formatAmountParts(5)).toEqual({
            integer: "5",
            decimals: ",00",
            unit: "€",
            unitPosition: "suffix",
            whole: true,
        });
    });

    it("reports an amount with cents as not whole", () => {
        expect(formatAmountParts(8.5).whole).toBe(false);
        expect(formatAmountParts(1.005)).toMatchObject({
            integer: "1",
            decimals: ",01",
            whole: false,
        });
    });

    it("reports an amount whose cents round to zero as whole", () => {
        expect(formatAmountParts(9.995)).toMatchObject({
            integer: "10",
            decimals: ",00",
            whole: true,
        });
    });

    it("keeps the locale group separators in the integer", () => {
        const parts = formatAmountParts(1500);
        expect(parts.integer).toBe("1\u00a0500");
        expect(parts.unit).toBe("€");
    });

    it("splits an amount with cents", () => {
        expect(formatAmountParts(12.5)).toMatchObject({
            integer: "12",
            decimals: ",50",
            unit: "€",
        });
    });

    it("pads a single decimal to cents in every currency", () => {
        expect(formatAmountParts(12.3, "usd")).toMatchObject({
            integer: "12",
            decimals: ".30",
            unit: "$",
        });
    });

    it("rounds the amount to cents before splitting it", () => {
        expect(formatAmountParts(22.999)).toMatchObject({
            integer: "23",
            decimals: ",00",
        });
    });

    it("reports a leading symbol as a prefix", () => {
        expect(formatAmountParts(1234.56, "usd")).toMatchObject({
            unit: "$",
            unitPosition: "prefix",
        });
    });

    it("agrees with formatAmount about the number itself", () => {
        for (const amount of [0, 5, 8.5, 12.5, 22.999, 1500, 1234.56]) {
            for (const currency of ["eur", "usd", "gbp"] as const) {
                const parts = formatAmountParts(amount, currency);
                const formatted = formatAmount(amount, currency);
                const digits = (s: string) => s.replace(/\D/g, "");
                expect(digits(parts.integer)).toBe(
                    digits(formatted).slice(0, digits(parts.integer).length)
                );
                expect(formatted).toContain(parts.unit);
            }
        }
    });
});

describe("percentAmountParts", () => {
    it("carries no decimals and a trailing unit", () => {
        expect(percentAmountParts(10)).toEqual({
            integer: "10",
            unit: "%",
            unitPosition: "suffix",
        });
    });

    it("takes the percent as sent, without Intl rounding", () => {
        expect(percentAmountParts(7.5).integer).toBe("7.5");
    });
});
