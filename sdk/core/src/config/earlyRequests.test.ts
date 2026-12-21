import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrakWalletSdkConfig } from "../types/config";
import {
    configCacheKey,
    knownMerchantId,
    pageScope,
    readConfigCacheEntry,
    readFreshRewards,
    resolveUrl,
    rewardsUrl,
    startEarlyRequests,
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

describe("knownMerchantId", () => {
    const resolved = { isResolved: true, merchantId: "resolved" };
    const page = "0b9e4f1a-6c1d-4a4e-9a58-3f6f2f4c1c11";

    beforeEach(() => sessionStorage.clear());

    it.each([
        { resolved, session: "tab", expected: "resolved" },
        { resolved: undefined, session: "tab", expected: "tab" },
        {
            resolved: { isResolved: false, merchantId: "" },
            session: "tab",
            expected: "tab",
        },
        { resolved: undefined, session: undefined, expected: page },
        { resolved: undefined, session: "", expected: "" },
    ])(
        "is $expected for resolved $resolved and session $session",
        ({ resolved, session, expected }) => {
            if (session !== undefined) {
                sessionStorage.setItem("frak-merchant-id", session);
            }

            expect(knownMerchantId(resolved, page)).toBe(expected);
        }
    );

    it("ignores a stated id that is not a UUID", () => {
        expect(knownMerchantId(undefined, "merchant-1")).toBeUndefined();
        expect(knownMerchantId(undefined)).toBeUndefined();
    });

    it("skips an unreadable sessionStorage", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("denied", "SecurityError");
        });

        expect(knownMerchantId(undefined, page)).toBe(page);
        vi.restoreAllMocks();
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

describe("startEarlyRequests", () => {
    const ID = "0b9e4f1a-6c1d-4a4e-9a58-3f6f2f4c1c11";
    const RESOLVE =
        "https://backend.frak.id/user/merchant/resolve?domain=shop.example&lang=fr";
    const REWARDS = `https://backend.frak.id/user/merchant/estimated-rewards?merchantId=${ID}`;
    let fetchSpy: ReturnType<typeof vi.fn>;

    function config(
        overrides: Partial<FrakWalletSdkConfig> & { merchantId?: string } = {}
    ): FrakWalletSdkConfig {
        const { merchantId, ...rest } = { merchantId: ID, ...overrides };
        return {
            domain: "shop.example",
            metadata: { name: "Shop", lang: "fr", merchantId },
            ...rest,
        };
    }

    function storeFreshRewards() {
        localStorage.setItem(
            `frak-rewards:${ID}`,
            JSON.stringify({ rewards: [], fetchedAt: Date.now() })
        );
    }

    function storeConfig(age: number, isResolved = true) {
        localStorage.setItem(
            "frak-config-cache:shop.example:fr",
            JSON.stringify({
                config: { isResolved, merchantId: ID },
                timestamp: Date.now() - age,
            })
        );
    }

    function requested(): string[] {
        return fetchSpy.mock.calls.map(([url]) => url);
    }

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        delete window.__frakEarlyRequests;
        fetchSpy = vi.fn(() => new Promise<Response>(() => {}));
        vi.stubGlobal("fetch", fetchSpy);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("does nothing when the page names no merchant", () => {
        expect(startEarlyRequests(config({ merchantId: undefined }))).toBe(
            false
        );
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("does nothing, and does not throw, for a config without metadata", () => {
        sessionStorage.setItem("frak-merchant-id", ID);

        expect(startEarlyRequests({} as FrakWalletSdkConfig)).toBe(false);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("starts rewards but not /resolve when the page scope has no domain", () => {
        expect(startEarlyRequests(config({ domain: "" }))).toBe(true);

        expect(requested()).toEqual([REWARDS]);
    });

    it("does nothing for a merchant id that is not a UUID", () => {
        sessionStorage.setItem("frak-merchant-id", "merchant-1");

        expect(startEarlyRequests(config({ merchantId: "merchant-1" }))).toBe(
            false
        );
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("does nothing, and does not throw, when sessionStorage throws", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("denied", "SecurityError");
        });

        expect(startEarlyRequests(config({ merchantId: undefined }))).toBe(
            false
        );
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("starts both requests when storage throws but the id is in the config", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new DOMException("denied", "SecurityError");
        });

        expect(startEarlyRequests(config())).toBe(true);
        expect(requested()).toEqual([REWARDS, RESOLVE]);
    });

    it("starts both requests on a cold visit", () => {
        expect(startEarlyRequests(config())).toBe(true);

        expect(requested()).toEqual([REWARDS, RESOLVE]);
    });

    it("parks each request where takeEarlyRequest finds it", () => {
        startEarlyRequests(config());

        expect(takeEarlyRequest(RESOLVE)).toBeInstanceOf(Promise);
        expect(takeEarlyRequest(REWARDS)).toBeInstanceOf(Promise);
    });

    it("starts a request once however often it is called", () => {
        startEarlyRequests(config());
        startEarlyRequests(config());

        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it("skips rewards when the stored entry is fresh", () => {
        storeFreshRewards();

        expect(startEarlyRequests(config())).toBe(true);
        expect(requested()).toEqual([RESOLVE]);
    });

    it("skips /resolve when the cached config is fresh", () => {
        storeConfig(29_000);

        expect(startEarlyRequests(config())).toBe(true);
        expect(requested()).toEqual([REWARDS]);
    });

    it("still reports the merchant when both caches are fresh", () => {
        storeFreshRewards();
        storeConfig(1_000);

        expect(startEarlyRequests(config())).toBe(true);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("refreshes a cached config older than 30 s or unresolved", () => {
        storeConfig(30_000);
        storeFreshRewards();
        startEarlyRequests(config());
        expect(requested()).toEqual([RESOLVE]);

        fetchSpy.mockClear();
        delete window.__frakEarlyRequests;
        storeConfig(0, false);
        startEarlyRequests(config());
        expect(requested()).toEqual([RESOLVE]);
    });

    it("uses the merchant id the tab stored when the config has none", () => {
        sessionStorage.setItem("frak-merchant-id", ID);

        expect(startEarlyRequests(config({ merchantId: undefined }))).toBe(
            true
        );
        expect(requested()).toEqual([REWARDS, RESOLVE]);
    });

    it("prefers the stored id over the config's, as the SDK does", () => {
        const stored = "11111111-1111-4111-8111-111111111111";
        sessionStorage.setItem("frak-merchant-id", stored);

        startEarlyRequests(config());

        expect(requested()[0]).toBe(
            `https://backend.frak.id/user/merchant/estimated-rewards?merchantId=${stored}`
        );
    });

    it("prefers the cached config's id, of any age, over both", () => {
        const cached = "22222222-2222-4222-8222-222222222222";
        localStorage.setItem(
            "frak-config-cache:shop.example:fr",
            JSON.stringify({
                config: { isResolved: true, merchantId: cached },
                timestamp: Date.now() - 3_600_000,
            })
        );
        sessionStorage.setItem(
            "frak-merchant-id",
            "11111111-1111-4111-8111-111111111111"
        );

        startEarlyRequests(config());

        expect(requested()[0]).toBe(
            `https://backend.frak.id/user/merchant/estimated-rewards?merchantId=${cached}`
        );
    });

    describe("backend", () => {
        it("is production without env", () => {
            startEarlyRequests(config({ env: undefined }));

            expect(requested()).toEqual([REWARDS, RESOLVE]);
        });

        it("follows the named stage", () => {
            startEarlyRequests(config({ env: "dev" }));

            expect(requested()).toEqual([
                `https://backend.gcp-dev.frak.id/user/merchant/estimated-rewards?merchantId=${ID}`,
                "https://backend.gcp-dev.frak.id/user/merchant/resolve?domain=shop.example&lang=fr",
            ]);
        });

        it("follows an explicit pair, without a trailing slash", () => {
            startEarlyRequests(
                config({
                    env: {
                        wallet: "http://localhost:3000/",
                        backend: "http://localhost:3030/",
                    },
                })
            );

            expect(requested()).toEqual([
                `http://localhost:3030/user/merchant/estimated-rewards?merchantId=${ID}`,
                "http://localhost:3030/user/merchant/resolve?domain=shop.example&lang=fr",
            ]);
        });

        it("falls back to production without logging, and does not publish it", () => {
            const error = vi.spyOn(console, "error");
            window.__frakEnv = undefined;

            startEarlyRequests(config({ env: "staging" as never }));

            expect(requested()[0]).toBe(REWARDS);
            expect(error).not.toHaveBeenCalled();
            expect(window.__frakEnv).toBeUndefined();
        });
    });

    it("leaves a rejected request unreported when the SDK never takes it", async () => {
        fetchSpy.mockRejectedValue(new TypeError("Failed to fetch"));
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);

        startEarlyRequests(config());
        await new Promise((resolve) => setTimeout(resolve, 10));
        process.off("unhandledRejection", unhandled);

        expect(unhandled).not.toHaveBeenCalled();
    });
});
