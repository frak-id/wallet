import { endpointRows, finiteNumber, runPostHogEndpoint } from "./client";
import { explorerCardViewsEndpoint } from "./definitions";

// The explorer list waits on this call, so it gets a shorter budget than the dashboard.
const EXPLORER_ATTEMPT_TIMEOUT_MS = 5_000;

/** All-time `explorer_card_viewed` count per merchant id; `null` when PostHog failed (an empty map means no views). */
export async function queryExplorerCardViews(): Promise<Map<
    string,
    number
> | null> {
    const result = await runPostHogEndpoint(
        explorerCardViewsEndpoint,
        {},
        { attemptTimeoutMs: EXPLORER_ATTEMPT_TIMEOUT_MS }
    );
    if (!result) return null;
    return parseExplorerCardViewRows(endpointRows(result));
}

export function parseExplorerCardViewRows(
    rows: Record<string, unknown>[]
): Map<string, number> {
    const views = new Map<string, number>();
    for (const row of rows) {
        if (typeof row.merchant_id !== "string" || !row.merchant_id) continue;
        views.set(
            row.merchant_id,
            (views.get(row.merchant_id) ?? 0) + finiteNumber(row.views)
        );
    }
    return views;
}
