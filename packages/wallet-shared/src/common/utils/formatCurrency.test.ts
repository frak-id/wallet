import { describe, expect, it } from "vitest";
import { formatAmountRange, formatCurrency } from "./formatCurrency";

describe("formatCurrency", () => {
    it.each([
        ["en-US", 1234.5, "€1,234.50"],
        ["fr-FR", 1234.5, "1\u00a0234,50\u00a0€"],
        ["fr-FR", 1234567, "1\u00a0234\u00a0567,00\u00a0€"],
        ["fr-FR", 0, "0\u00a0€"],
    ])("formats %s %d as %s", (locale, amount, expected) => {
        expect(formatCurrency(amount, "EUR", locale)).toBe(expected);
    });
});

describe("formatAmountRange", () => {
    it.each([
        [12.5, 20, "12,50–20\u00a0€"],
        [9.995, 20, "10–20\u00a0€"],
        [1.005, 20, "1,01–20\u00a0€"],
        [1000, 5000, "1\u00a0000–5\u00a0000\u00a0€"],
    ])("formats %d to %d as %s", (min, max, expected) => {
        expect(formatAmountRange(min, max)).toBe(expected);
    });
});
