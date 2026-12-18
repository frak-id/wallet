/**
 * SDK config store — reactive singleton for the resolved merchant config.
 *
 * State lives directly on `window.__frakSdkConfig`.
 * Reactivity is handled via the `frak:config` CustomEvent on `window`.
 * Resolved configs are cached in localStorage (30 s TTL, stale-while-revalidate).
 *
 * Backend fetch responses are cached and deduplicated via `withCache`.
 * Also owns the `frak-merchant-id` sessionStorage compatibility key.
 */

import type { Language } from "../types/config";
import type {
    MerchantConfigResponse,
    SdkResolvedConfig,
} from "../types/resolvedConfig";
import { clearAllCache, withCache } from "../utils/cache";
import {
    CONFIG_CACHE_PREFIX,
    type ConfigCacheEntry,
    configCacheKey,
    isConfigEntryFresh,
    knownMerchantId,
    readConfigCacheEntry,
    resolveUrl,
    takeEarlyRequest,
} from "./earlyRequests";
import { getBackendUrl } from "./environment";
import { MERCHANT_ID_KEY } from "./merchantIdKey";

const GLOBAL_KEY = "__frakSdkConfig";

const cacheState: { key: string; domain?: string; lang?: Language } = {
    key: CONFIG_CACHE_PREFIX,
};

const isBrowser = typeof window !== "undefined";

declare global {
    interface Window {
        [GLOBAL_KEY]?: SdkResolvedConfig;
    }
    interface WindowEventMap {
        "frak:config": CustomEvent<SdkResolvedConfig>;
    }
}

function freshEmptyConfig(): SdkResolvedConfig {
    return { isResolved: false, merchantId: "" };
}

// localStorage cache, with an in-memory parsed copy.
let memoryEntry: ConfigCacheEntry | null = null;

function loadCacheEntry(): ConfigCacheEntry | null {
    if (!isBrowser) return null;
    const entry = readConfigCacheEntry(cacheState.key);
    if (entry) memoryEntry = entry;
    return entry;
}

function readCache(): SdkResolvedConfig | undefined {
    return (memoryEntry ?? loadCacheEntry())?.config;
}

function isCacheFresh(): boolean {
    const entry = memoryEntry ?? loadCacheEntry();
    return entry ? isConfigEntryFresh(entry) : false;
}

function writeCache(config: SdkResolvedConfig): void {
    if (!isBrowser || !config.isResolved) return;
    try {
        const entry: ConfigCacheEntry = { config, timestamp: Date.now() };
        localStorage.setItem(cacheState.key, JSON.stringify(entry));
        memoryEntry = entry;
    } catch {}
}

function removeCache(key: string = cacheState.key): void {
    if (!isBrowser) return;
    if (key === cacheState.key) memoryEntry = null;
    try {
        localStorage.removeItem(key);
    } catch {}
}

// Seed `window.__frakSdkConfig` from the localStorage cache. Do NOT call this at
// module top-level: that side effect contradicts `sideEffects: false` (a bundler
// may legally drop it) and forces a localStorage read on every consumer at import.
// It is invoked lazily from `getConfig` instead.
function initConfig(): void {
    if (!isBrowser) return;
    if (window[GLOBAL_KEY]) return;
    window[GLOBAL_KEY] = readCache() ?? freshEmptyConfig();
}

function getConfig(): SdkResolvedConfig {
    if (!isBrowser) return freshEmptyConfig();
    initConfig();
    return window[GLOBAL_KEY] ?? freshEmptyConfig();
}

function dispatch(config: SdkResolvedConfig): void {
    if (!isBrowser) return;
    window.dispatchEvent(new CustomEvent("frak:config", { detail: config }));
}

function getTargetDomain(domain?: string): string {
    return domain ?? (isBrowser ? window.location.hostname : "");
}

async function fetchFromBackend(
    targetDomain: string,
    lang?: Language
): Promise<MerchantConfigResponse | undefined> {
    try {
        const url = resolveUrl(getBackendUrl(), { domain: targetDomain, lang });
        const response = await (takeEarlyRequest(url) ?? fetch(url));

        if (!response.ok) {
            // Only a 404 drops the cache: other failures keep the last known merchant.
            if (response.status === 404) {
                removeCache(configCacheKey({ domain: targetDomain, lang }));
            }
            console.warn(
                `[Frak SDK] Merchant lookup failed for domain ${targetDomain}: ${response.status}`
            );
            return undefined;
        }

        const data = (await response.json()) as MerchantConfigResponse;

        // Write compatibility sessionStorage key
        if (isBrowser) {
            try {
                sessionStorage.setItem(MERCHANT_ID_KEY, data.merchantId);
            } catch {}
        }

        return data;
    } catch (error) {
        console.warn("[Frak SDK] Failed to fetch merchant config:", error);
        return undefined;
    }
}

export const sdkConfigStore: {
    getConfig: () => SdkResolvedConfig;
    get isResolved(): boolean;
    get isCacheFresh(): boolean;
    get isScoped(): boolean;
    setCacheScope(domain: string, lang?: Language): void;
    /** Publish `config`; `persist: false` keeps it out of the localStorage cache. */
    setConfig(config: SdkResolvedConfig, options?: { persist?: boolean }): void;
    reset(): void;
    clearCache(): void;
    resolve(
        domain?: string,
        lang?: Language
    ): Promise<MerchantConfigResponse | undefined>;
    getMerchantId(): string | undefined;
    resolveMerchantId(domain?: string): Promise<string | undefined>;
} = {
    getConfig,

    get isResolved(): boolean {
        return getConfig().isResolved;
    },

    get isCacheFresh(): boolean {
        return isCacheFresh();
    },

    /** True once setup has scoped the store to the page, so its environment and cached merchant id are known. */
    get isScoped(): boolean {
        return cacheState.domain !== undefined;
    },

    setCacheScope(domain: string, lang?: Language): void {
        const key = configCacheKey({ domain, lang });
        // Keeping the parsed entry makes a repeat `reset()` publish the same
        // object, so subscribers skip the render.
        if (key === cacheState.key) return;
        cacheState.key = key;
        cacheState.domain = domain;
        cacheState.lang = lang;
        memoryEntry = null;
    },

    setConfig(
        config: SdkResolvedConfig,
        options?: { persist?: boolean }
    ): void {
        if (isBrowser) window[GLOBAL_KEY] = config;
        if (options?.persist !== false) writeCache(config);
        dispatch(config);

        // Keep sessionStorage merchantId in sync
        if (isBrowser && config.merchantId) {
            try {
                sessionStorage.setItem(MERCHANT_ID_KEY, config.merchantId);
            } catch {}
        }
    },

    reset(): void {
        const next = readCache() ?? freshEmptyConfig();
        if (isBrowser) window[GLOBAL_KEY] = next;
        dispatch(next);
    },

    clearCache(): void {
        removeCache();
        clearAllCache();
        if (isBrowser) {
            try {
                sessionStorage.removeItem(MERCHANT_ID_KEY);
            } catch {}
        }
    },

    resolve(
        domain?: string,
        lang?: Language
    ): Promise<MerchantConfigResponse | undefined> {
        // No args: the page's own scope, so this joins `setupClient`'s request.
        const scoped = domain === undefined && lang === undefined;
        const targetDomain = getTargetDomain(
            scoped ? cacheState.domain : domain
        );
        const targetLang = scoped ? cacheState.lang : lang;
        if (!targetDomain) {
            return Promise.resolve(undefined);
        }

        const cacheKey = `sdkConfig:${targetDomain}:${targetLang ?? ""}`;

        return withCache(
            async () => {
                const result = await fetchFromBackend(targetDomain, targetLang);
                // Throw on failure so withCache doesn't cache undefined
                if (!result) {
                    throw new Error("Config resolution returned empty");
                }
                return result;
            },
            { cacheKey, cacheTime: Number.POSITIVE_INFINITY }
        ).catch(() => undefined);
    },

    getMerchantId(): string | undefined {
        return knownMerchantId(getConfig());
    },

    async resolveMerchantId(domain?: string): Promise<string | undefined> {
        const fast = sdkConfigStore.getMerchantId();
        if (fast) return fast;

        const config = await sdkConfigStore.resolve(domain);
        return config?.merchantId;
    },
};
