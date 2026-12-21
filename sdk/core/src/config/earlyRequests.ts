import type { MerchantReward } from "../types";
import type { FrakWalletSdkConfig, Language } from "../types/config";
import type { SdkResolvedConfig } from "../types/resolvedConfig";
import { detectPageLanguage } from "../utils/i18n/detectPageLanguage";
import { isUuid } from "../utils/uuid";
import { peekEnvironment } from "./environment";
import { MERCHANT_ID_KEY } from "./merchantIdKey";

/** localStorage prefix of the resolved-config cache; the full key is {@link configCacheKey}. */
export const CONFIG_CACHE_PREFIX = "frak-config-cache";
const CONFIG_CACHE_TTL_MS = 30_000;
/** localStorage prefix of a merchant's rewards entry (`frak-rewards:<merchantId>`). */
const REWARDS_STORAGE_PREFIX = "frak-rewards:";
/** The listener's `staleTime` for the same query. */
export const REWARDS_TTL_MS: number = 5 * 60 * 1000;
/** Past this age the SDK ignores a request the shim started: the SDK skipped it at setup, and adopting it later would store a stale answer as fresh. */
const EARLY_REQUEST_MAX_AGE_MS = 30_000;

/** @ignore */
export type RewardsEntry = { rewards: MerchantReward[]; fetchedAt: number };

/** The domain and language a page's config cache and `/resolve` are scoped to. */
export type PageScope = { domain: string; lang?: Language };

const EARLY_REQUESTS_KEY = "__frakEarlyRequests";

/** A request the shim started, and when. */
export type EarlyRequest = { response: Promise<Response>; startedAt: number };

declare global {
    interface Window {
        [EARLY_REQUESTS_KEY]?: Map<string, EarlyRequest>;
    }
}

/** What the config cache stores under {@link configCacheKey}. */
export type ConfigCacheEntry = {
    config: SdkResolvedConfig;
    timestamp: number;
};

export function pageScope(config: FrakWalletSdkConfig): PageScope {
    return {
        domain:
            config.domain ??
            (typeof window !== "undefined" ? window.location.hostname : ""),
        lang: config.metadata.lang ?? detectPageLanguage(),
    };
}

export function configCacheKey(scope: PageScope): string {
    return `${CONFIG_CACHE_PREFIX}:${scope.domain}:${scope.lang ?? ""}`;
}

export function resolveUrl(backend: string, scope: PageScope): string {
    const langParam = scope.lang
        ? `&lang=${encodeURIComponent(scope.lang)}`
        : "";
    return `${backend}/user/merchant/resolve?domain=${encodeURIComponent(scope.domain)}${langParam}`;
}

export function rewardsUrl(backend: string, merchantId: string): string {
    return `${backend}/user/merchant/estimated-rewards?merchantId=${encodeURIComponent(merchantId)}`;
}

/** The resolved config stored under `key`, or `null` when missing, unresolved or unreadable. */
export function readConfigCacheEntry(key: string): ConfigCacheEntry | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const entry: ConfigCacheEntry = JSON.parse(raw);
        return entry.config?.isResolved ? entry : null;
    } catch {
        return null;
    }
}

export function isConfigEntryFresh(entry: ConfigCacheEntry): boolean {
    return Date.now() - entry.timestamp < CONFIG_CACHE_TTL_MS;
}

/** The merchant's rewards from localStorage, only while younger than {@link REWARDS_TTL_MS}. */
export function readFreshRewards(merchantId: string): RewardsEntry | undefined {
    try {
        const raw = localStorage.getItem(REWARDS_STORAGE_PREFIX + merchantId);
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

/** Saves the merchant's rewards for {@link readFreshRewards}; a full or blocked store is ignored. */
export function storeRewards(merchantId: string, entry: RewardsEntry): void {
    try {
        localStorage.setItem(
            REWARDS_STORAGE_PREFIX + merchantId,
            JSON.stringify(entry)
        );
    } catch {}
}

function readSessionMerchantId(): string | null {
    try {
        return sessionStorage.getItem(MERCHANT_ID_KEY);
    } catch {
        return null;
    }
}

/**
 * The merchant id the SDK holds for a page, best first: the resolved config's, the tab's
 * sessionStorage id, then a UUID the page states in `metadata.merchantId`. Whoever asks for the
 * rewards early and whoever asks at setup must agree on it, or the early request goes unused.
 */
export function knownMerchantId(
    resolved: SdkResolvedConfig | undefined,
    stated?: string
): string | undefined {
    if (resolved?.isResolved && resolved.merchantId) return resolved.merchantId;
    return readSessionMerchantId() ?? (isUuid(stated) ? stated : undefined);
}

function startOnce(url: string): void {
    const requests = window[EARLY_REQUESTS_KEY] ?? new Map();
    window[EARLY_REQUESTS_KEY] = requests;
    if (requests.has(url)) return;
    const response = fetch(url);
    // Marks a rejection handled, so a request the SDK never takes stays silent.
    response.catch(() => {});
    requests.set(url, { response, startedAt: Date.now() });
}

/**
 * Called by the components.js shim after it requests the loader. Starts `/resolve` and
 * estimated-rewards only when the page names its merchant and those caches are stale.
 * @returns whether the page names its merchant, which also gates the shim's chunk preload
 * @ignore
 */
export function startEarlyRequests(config: FrakWalletSdkConfig): boolean {
    // `FrakSetup.config` is written by the merchant, so it may lack `metadata`.
    if (!config.metadata) return false;
    const scope = pageScope(config);
    const cached = readConfigCacheEntry(configCacheKey(scope));
    const merchantId = knownMerchantId(
        cached?.config,
        config.metadata.merchantId
    );
    if (!isUuid(merchantId)) return false;

    const { backend } = peekEnvironment(config.env);
    if (!readFreshRewards(merchantId)) {
        startOnce(rewardsUrl(backend, merchantId));
    }
    // No domain, no `/resolve`: the store resolves nothing for one, so the request would go unused.
    if (scope.domain && (!cached || !isConfigEntryFresh(cached))) {
        startOnce(resolveUrl(backend, scope));
    }
    return true;
}

/** The response the shim already requested for `url`, handed over once. */
export function takeEarlyRequest(url: string): Promise<Response> | undefined {
    if (typeof window === "undefined") return undefined;
    const requests = window[EARLY_REQUESTS_KEY];
    const request = requests?.get(url);
    requests?.delete(url);
    const fresh =
        request && Date.now() - request.startedAt < EARLY_REQUEST_MAX_AGE_MS;
    return fresh ? request.response : undefined;
}
