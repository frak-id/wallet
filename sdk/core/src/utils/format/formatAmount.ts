import type { Currency } from "../../types";
import { centsParts } from "./centsParts";
import { widenGroupSeparator } from "./widenGroupSeparator";

/**
 * Format a numeric amount as a localized currency string: whole amounts
 * without cents, anything else with two decimals
 * @param amount - The raw numeric amount to format
 * @param currency - Optional currency config; defaults to EUR/fr-FR when omitted
 * @returns Localized currency string (e.g. "1 500 €", "8,50 €", "$12.30")
 */
export function formatAmount(amount: number, currency?: Currency): string {
    const { parts, whole } = centsParts(amount, currency);
    return widenGroupSeparator(
        parts
            .filter(
                (part) =>
                    !whole ||
                    (part.type !== "decimal" && part.type !== "fraction")
            )
            .map((part) => part.value)
            .join("")
    );
}
