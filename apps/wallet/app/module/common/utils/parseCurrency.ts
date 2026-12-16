import type { Currency } from "@frak-labs/core-sdk";

const SUPPORTED = { eur: true, usd: true, gbp: true } satisfies Record<
    Currency,
    true
>;

/** A host's store currency, in any case; anything the reward formatter cannot show is dropped. */
export function parseCurrency(raw: unknown): Currency | undefined {
    if (typeof raw !== "string") return undefined;
    const value = raw.toLowerCase();
    return Object.hasOwn(SUPPORTED, value) ? (value as Currency) : undefined;
}
