import type { Currency } from "../../types";
import { getSupportedCurrency } from "./getSupportedCurrency";
import { getSupportedLocale } from "./getSupportedLocale";

/**
 * The amount rounded to cents by Intl, plus whether those cents are zero. Both
 * come from the same rounding, so 9.995 is whole ("10") and 1.005 is not.
 */
export function centsParts(
    amount: number,
    currency?: Currency
): { parts: Intl.NumberFormatPart[]; whole: boolean } {
    const parts = new Intl.NumberFormat(getSupportedLocale(currency), {
        style: "currency",
        currency: getSupportedCurrency(currency),
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).formatToParts(amount);
    const whole = parts.every(
        (part) => part.type !== "fraction" || /^0+$/.test(part.value)
    );
    return { parts, whole };
}
