import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { configCacheKey, pageScope } from "../config/earlyRequests";
import type { FrakClient, FrakWalletSdkConfig } from "../types";

const sendLifecycle = vi.hoisted(() => vi.fn());

vi.mock("../utils/analytics/sdkAnalytics", () => ({
    acquireSdkAnalytics: vi.fn(() => ({
        analytics: undefined,
        release: vi.fn(),
    })),
    getSdkAnalytics: vi.fn(() => undefined),
}));

vi.mock("../config/clientId", () => ({
    getClientId: vi.fn(() => "anon-client-id"),
    getClientIdAsync: vi.fn(async () => "anon-client-id"),
    initClientId: vi.fn(async () => "anon-client-id"),
}));

vi.mock("../identity/sign", () => ({
    signProof: vi.fn(async () => null),
}));

vi.mock("./ssoUrlListener", () => ({
    setupSsoUrlListener: vi.fn(),
}));

vi.mock("./transports/iframeLifecycleManager", () => ({
    createIFrameLifecycleManager: vi.fn(() => ({
        isConnected: Promise.resolve(true),
        handleEvent: vi.fn(),
    })),
}));

vi.mock("@frak-labs/frame-connector", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@frak-labs/frame-connector")>()),
    createRpcClient: vi.fn(() => ({
        sendLifecycle,
        request: vi.fn(),
        listen: vi.fn(),
        cleanup: vi.fn(),
    })),
}));

const DOMAIN = "merchant.example.com";
const config: FrakWalletSdkConfig = {
    metadata: { name: "Test Merchant" },
    domain: DOMAIN,
};
const cacheKey = configCacheKey(pageScope(config));

function seedStaleCachedMerchant() {
    const entry = {
        config: {
            isResolved: true,
            merchantId: "m-1",
            domain: DOMAIN,
            allowedDomains: [DOMAIN],
            name: "Test Merchant",
        },
        timestamp: Date.now() - 60_000,
    };
    localStorage.setItem(cacheKey, JSON.stringify(entry));
}

function cachedConfig() {
    const raw = localStorage.getItem(cacheKey);
    return raw ? JSON.parse(raw).config : undefined;
}

function stubResolveEndpoint() {
    let answer!: (response: Response) => void;
    const answered = new Promise<Response>((resolve) => {
        answer = resolve;
    });
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
        String(input).includes("/user/merchant/resolve")
            ? answered
            : Promise.resolve(new Response("", { status: 404 }))
    );
    vi.stubGlobal("fetch", fetchMock);
    return {
        fetchMock,
        succeed: (merchantId: string) =>
            answer(
                new Response(
                    JSON.stringify({
                        merchantId,
                        name: "Merchant",
                        domain: DOMAIN,
                        allowedDomains: [DOMAIN],
                    })
                )
            ),
        fail: () => answer(new Response("", { status: 503 })),
        notFound: () => answer(new Response("", { status: 404 })),
    };
}

function sentConfigs() {
    return sendLifecycle.mock.calls
        .map(([event]) => event)
        .filter((event) => event.clientLifecycle === "resolved-config")
        .map(({ data }) => ({
            merchantId: data.merchantId,
            allowedDomains: data.allowedDomains,
        }));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("createIFrameFrakClient merchant config lifecycle", () => {
    const clients: FrakClient[] = [];

    async function startClient() {
        const { createIFrameFrakClient } = await import(
            "./createIFrameFrakClient"
        );
        const iframe = document.createElement("iframe");
        document.body.appendChild(iframe);
        const client = await createIFrameFrakClient({ config, iframe });
        clients.push(client);
        return client;
    }

    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        vi.spyOn(console, "warn").mockImplementation(() => {});
        localStorage.clear();
        sessionStorage.clear();
        delete window.__frakSdkConfig;
    });

    afterEach(async () => {
        await Promise.all(
            clients.splice(0).map((c) => c.destroy({ detachOnly: true }))
        );
        document.body.innerHTML = "";
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test("a client destroyed while the merchant lookup is in flight writes nothing when it answers", async () => {
        const backend = stubResolveEndpoint();
        const client = await startClient();
        await client.waitForConnection;
        await settle();

        await client.destroy();
        const configEvents: Event[] = [];
        const onConfig = (event: Event) => configEvents.push(event);
        window.addEventListener("frak:config", onConfig);
        backend.succeed("m-1");
        await client.waitForSetup;
        await settle();
        window.removeEventListener("frak:config", onConfig);

        expect(localStorage.getItem(cacheKey)).toBeNull();
        expect(window.__frakSdkConfig).toEqual({
            isResolved: false,
            merchantId: "",
        });
        expect(configEvents).toEqual([]);
        expect(sentConfigs()).toEqual([]);
    });

    test("a failed refresh leaves the cached merchant in the store, the cache and the listener", async () => {
        seedStaleCachedMerchant();
        const backend = stubResolveEndpoint();
        const client = await startClient();
        await client.waitForSetup;

        backend.fail();
        await settle();

        expect(sentConfigs()).toEqual([
            { merchantId: "m-1", allowedDomains: [DOMAIN] },
        ]);
        expect(window.__frakSdkConfig?.merchantId).toBe("m-1");
        expect(cachedConfig()).toMatchObject({
            merchantId: "m-1",
            allowedDomains: [DOMAIN],
        });
    });

    test("a failed lookup with no cache still sends a config, and caches nothing", async () => {
        const backend = stubResolveEndpoint();
        const client = await startClient();

        backend.fail();
        await client.waitForSetup;
        await settle();

        expect(sentConfigs()).toEqual([{ merchantId: "", allowedDomains: [] }]);
        expect(cachedConfig()).toBeUndefined();
    });

    test("a merchant the backend no longer knows is dropped from the cache, so the next load does not trust it", async () => {
        seedStaleCachedMerchant();
        const firstLoad = stubResolveEndpoint();
        const first = await startClient();
        await first.waitForSetup;
        firstLoad.notFound();
        await settle();

        expect(sentConfigs()).toEqual([
            { merchantId: "m-1", allowedDomains: [DOMAIN] },
        ]);
        expect(cachedConfig()).toBeUndefined();

        await first.destroy({ detachOnly: true });
        vi.resetModules();
        sendLifecycle.mockClear();
        delete window.__frakSdkConfig;
        const secondLoad = stubResolveEndpoint();
        const second = await startClient();
        secondLoad.notFound();
        await second.waitForSetup;
        await settle();

        expect(sentConfigs()).toEqual([{ merchantId: "", allowedDomains: [] }]);
        expect(cachedConfig()).toBeUndefined();
    });

    test("a successful refresh caches the fresh config and sends it after the cached one", async () => {
        seedStaleCachedMerchant();
        const backend = stubResolveEndpoint();
        const client = await startClient();
        await client.waitForSetup;

        backend.succeed("m-2");
        await settle();

        expect(sentConfigs().map((sent) => sent.merchantId)).toEqual([
            "m-1",
            "m-2",
        ]);
        expect(window.__frakSdkConfig?.merchantId).toBe("m-2");
        expect(cachedConfig()).toMatchObject({ merchantId: "m-2" });
    });
});
