import { getBackendUrl } from "../config/environment";
import { sdkConfigStore } from "../config/sdkConfigStore";
import type { MerchantReward } from "../types";
import { withCache } from "../utils/cache";

/** @ignore */
export type RewardsEntry = { rewards: MerchantReward[]; fetchedAt: number };

/** The listener's `staleTime` for the same query. */
const REWARDS_TTL_MS = 5 * 60 * 1000;
const STORAGE_PREFIX = "frak-rewards:";

function readStored(merchantId: string): RewardsEntry | undefined {
    try {
        const raw = localStorage.getItem(STORAGE_PREFIX + merchantId);
        const entry: RewardsEntry | null = raw ? JSON.parse(raw) : null;
        if (
            entry &&
            Array.isArray(entry.rewards) &&
            Date.now() - entry.fetchedAt < REWARDS_TTL_MS
        ) {
            return entry;
        }
    } catch {}
    return undefined;
}

async function fetchEntry(merchantId: string): Promise<RewardsEntry> {
    const stored = readStored(merchantId);
    if (stored) return stored;

    // No credentials and no custom header: a simple CORS GET, so no preflight.
    const response = await fetch(
        `${getBackendUrl()}/user/merchant/estimated-rewards?merchantId=${encodeURIComponent(merchantId)}`
    );
    if (!response.ok) {
        throw new Error(`Estimated rewards failed: ${response.status}`);
    }
    const data = (await response.json()) as { rewards?: MerchantReward[] };
    if (!Array.isArray(data.rewards)) {
        throw new Error("Estimated rewards: malformed response");
    }

    const entry = { rewards: data.rewards, fetchedAt: Date.now() };
    try {
        localStorage.setItem(
            STORAGE_PREFIX + merchantId,
            JSON.stringify(entry)
        );
    } catch {}
    return entry;
}

/**
 * The merchant's rewards with the time they were fetched. Memory and
 * localStorage cached for 5 minutes, in-flight calls shared; a failure is never cached.
 * @ignore
 */
export function fetchRewardsEntry(merchantId: string): Promise<RewardsEntry> {
    return withCache(() => fetchEntry(merchantId), {
        cacheKey: `merchantRewards:${merchantId}`,
        cacheTime: REWARDS_TTL_MS,
    });
}

/**
 * Fetch the merchant's estimated rewards straight from the backend, without the wallet iframe.
 *
 * Needs no client, so it works as soon as the page loads. Cached for 5 minutes
 * in memory and in `localStorage`, so a new session within that window needs no request;
 * the SDK starts it as soon as it is set up.
 *
 * @param merchantId - The merchant to read. Defaults to the one resolved for the current domain.
 * @returns The merchant's reward offers, one per live campaign
 */
export async function getMerchantRewards(
    merchantId?: string
): Promise<MerchantReward[]> {
    const id = merchantId ?? (await sdkConfigStore.resolveMerchantId());
    if (!id) throw new Error("No merchant found for this domain");
    return (await fetchRewardsEntry(id)).rewards;
}
