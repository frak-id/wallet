import type { Currency } from "../../types";
import { centsParts } from "./centsParts";
import { widenGroupSeparator } from "./widenGroupSeparator";

/**
 * A formatted amount, pre-split into the pieces a display surface styles
 * differently. `unitPosition` keeps it locale-safe: `fr-FR` puts the symbol
 * last (`"12,50 €"`), `en-US` first (`"$12.50"`).
 */
export type RewardAmountParts = {
    /** Integer digits with their locale group separators, e.g. `"1 500"`. */
    integer: string;
    /**
     * Decimal separator plus two fraction digits, e.g. `",50"`, or `",00"`
     * for a whole amount; absent for a percentage.
     */
    decimals?: string;
    /** Currency symbol or `"%"`. */
    unit: string;
    unitPosition: "prefix" | "suffix";
    /** Money only: the cents round to zero, as {@link formatAmount} drops them. */
    whole?: boolean;
};

/**
 * Split a money amount into display parts, from the same rounding as
 * {@link formatAmount} so the two can never disagree about the number.
 */
export function formatAmountParts(
    amount: number,
    currency?: Currency
): RewardAmountParts {
    const { parts, whole } = centsParts(amount, currency);

    let integer = "";
    let fraction = "";
    let unit = "";
    let unitPosition: RewardAmountParts["unitPosition"] = "suffix";
    let seenInteger = false;

    for (const part of parts) {
        switch (part.type) {
            case "integer":
            case "group":
                integer += widenGroupSeparator(part.value);
                seenInteger = true;
                break;
            case "decimal":
            case "fraction":
                fraction += part.value;
                break;
            case "currency":
                unit = part.value;
                // A symbol seen before any digit leads the number.
                unitPosition = seenInteger ? "suffix" : "prefix";
                break;
            default:
                // `literal` is spacing the consumer re-creates itself.
                break;
        }
    }

    return {
        integer,
        decimals: fraction,
        unit,
        unitPosition,
        whole,
    };
}

/**
 * Split a percentage reward into display parts. Built by hand: the backend
 * sends a whole percent, which `Intl`'s `style: "percent"` would rescale.
 */
export function percentAmountParts(percent: number): RewardAmountParts {
    return {
        integer: String(percent),
        unit: "%",
        unitPosition: "suffix",
    };
}
