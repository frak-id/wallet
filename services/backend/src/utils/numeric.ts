/**
 * Numeric coercion + guarded ratios for SQL aggregate results.
 *
 * Postgres returns `numeric` and large counts as strings via the
 * postgres.js driver; both helpers collapse `null`, `undefined` and
 * non-finite values to `0` so downstream JSON serialisation never
 * trips Elysia's TypeBox `t.Number()` validator (`AllowNaN` defaults
 * to false — a single NaN escaping a response handler turns the whole
 * endpoint into a 422).
 */

export function toNumber(value: string | number | null | undefined): number {
    if (value === null || value === undefined) return 0;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
}

/** Sums decimal `amount` strings per key, skipping rows without one. */
export function sumAmountsBy<T extends { amount: string }>(
    rows: readonly T[],
    keyOf: (row: T) => string | null | undefined
): Map<string, number> {
    const sums = new Map<string, number>();
    for (const row of rows) {
        const key = keyOf(row);
        if (!key) continue;
        sums.set(key, (sums.get(key) ?? 0) + Number.parseFloat(row.amount));
    }
    return sums;
}

/**
 * Guarded division — returns `0` when the denominator is zero or
 * either operand is non-finite. Centralises the
 * `denom > 0 ? num / denom : 0` pattern used by every derived ratio
 * (CPA, ROI, sharing rate, conversion %, etc.).
 */
/** Rounds to 6 decimals, dropping sub-cent float drift from summed amounts. */
export function roundAmount(amount: number): number {
    return Math.round(amount * 1_000_000) / 1_000_000;
}

export function safeRatio(num: number, denom: number): number {
    if (!denom || !Number.isFinite(num) || !Number.isFinite(denom)) return 0;
    const value = num / denom;
    return Number.isFinite(value) ? value : 0;
}
