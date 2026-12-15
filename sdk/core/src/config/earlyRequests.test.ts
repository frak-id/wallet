import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrakWalletSdkConfig } from "../types/config";
import {
    configCacheKey,
    pageScope,
    readConfigCacheEntry,
    readFreshRewards,
    resolveUrl,
    rewardsUrl,
    storeRewards,
    takeEarlyRequest,
} from "./earlyRequests";

const BACKEND = "https://backend.frak.id";

function pageConfig(
    overrides: Partial<FrakWalletSdkConfig> = {}
): FrakWalletSdkConfig {
    return {
        metadata: { name: "Shop" },
        ...overrides,
    };
}

describe("the URLs and keys the shim and core share", () => {
    it("builds the resolve URL with and without a language", () => {
        expect(
            resolveUrl(BACKEND, { domain: "shop.example", lang: "fr" })
        ).toBe(
            "https://backend.frak.id/user/merchant/resolve?domain=shop.example&lang=fr"
        );
        expect(resolveUrl(BACKEND, { domain: "shop.example" })).toBe(
            "https://backend.frak.id/user/merchant/resolve?domain=shop.example"
        );
    });

    it("encodes the domain in the resolve URL", () => {
        expect(resolveUrl(BACKEND, { domain: "a b&c" })).toBe(
            "https://backend.frak.id/user/merchant/resolve?domain=a%20b%26c"
        );
    });

    it("builds the estimated-rewards URL", () => {
        expect(rewardsUrl(BACKEND, "m 1")).toBe(
            "https://backend.frak.id/user/merchant/estimated-rewards?merchantId=m%201"
        );
    });

    it("keys the config cache by domain and language", () => {
        expect(configCacheKey({ domain: "shop.example", lang: "en" })).toBe(
            "frak-config-cache:shop.example:en"
        );
        expect(configCacheKey({ domain: "shop.example" })).toBe(
            "frak-config-cache:shop.example:"
        );
    });
});

describe("pageScope", () => {
    afterEach(() => {
        document.documentElement.lang = "";
        vi.unstubAllGlobals();
    });

    it("prefers the configured domain and language", () => {
        document.documentElement.lang = "en";

        expect(
            pageScope(
                pageConfig({
                    domain: "configured.example",
                    metadata: { name: "Shop", lang: "fr" },
                })
            )
        ).toEqual({ domain: "configured.example", lang: "fr" });
    });

    it("falls back to the hostname and the page language", () => {
        document.documentElement.lang = "fr-FR";

        expect(pageScope(pageConfig())).toEqual({
            domain: window.location.hostname,
            lang: "fr",
        });
    });
});

describe("the freshness rules", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers();
        vi.setSystemTime(1_000_000);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("reads a resolved config entry and ignores an unresolved one", () => {
        const resolved = {
            config: { isResolved: true, merchantId: "m" },
            timestamp: 1_000_000,
        };
        localStorage.setItem("k:resolved", JSON.stringify(resolved));
        localStorage.setItem(
            "k:unresolved",
            JSON.stringify({
                config: { isResolved: false, merchantId: "" },
                timestamp: 1_000_000,
            })
        );
        localStorage.setItem("k:broken", "{nope");

        expect(readConfigCacheEntry("k:resolved")).toEqual(resolved);
        expect(readConfigCacheEntry("k:unresolved")).toBeNull();
        expect(readConfigCacheEntry("k:broken")).toBeNull();
        expect(readConfigCacheEntry("k:missing")).toBeNull();
    });

    it("reads back the rewards it stored", () => {
        const entry = { rewards: [], fetchedAt: Date.now() };

        storeRewards("m", entry);

        expect(readFreshRewards("m")).toEqual(entry);
    });

    it("keeps rewards for 5 minutes and no longer", () => {
        const store = (age: number) =>
            localStorage.setItem(
                "frak-rewards:m",
                JSON.stringify({ rewards: [], fetchedAt: Date.now() - age })
            );

        store(5 * 60 * 1000 - 1);
        expect(readFreshRewards("m")).toBeDefined();

        store(5 * 60 * 1000);
        expect(readFreshRewards("m")).toBeUndefined();
    });
});

describe("takeEarlyRequest", () => {
    const URL =
        "https://backend.frak.id/user/merchant/resolve?domain=shop.example";

    function plant(url = URL) {
        const response = Promise.resolve(new Response());
        window.__frakEarlyRequests = new Map([
            [url, { response, startedAt: Date.now() }],
        ]);
        return response;
    }

    beforeEach(() => {
        delete window.__frakEarlyRequests;
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        delete window.__frakEarlyRequests;
    });

    it("has nothing to hand over when none was started", () => {
        expect(takeEarlyRequest(URL)).toBeUndefined();
    });

    it("hands the request over once", () => {
        const response = plant();

        expect(takeEarlyRequest(URL)).toBe(response);
        expect(takeEarlyRequest(URL)).toBeUndefined();
    });

    it("hands over only the request for that URL", () => {
        const response = plant();

        expect(takeEarlyRequest(`${URL}&lang=fr`)).toBeUndefined();
        expect(takeEarlyRequest(URL)).toBe(response);
    });

    it("hands a request over for 30 s, then drops it", () => {
        const response = plant();
        vi.advanceTimersByTime(29_999);
        expect(takeEarlyRequest(URL)).toBe(response);

        plant();
        vi.advanceTimersByTime(30_000);
        expect(takeEarlyRequest(URL)).toBeUndefined();
        expect(takeEarlyRequest(URL)).toBeUndefined();
    });
});
