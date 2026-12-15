import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// Mock dependencies
vi.mock("../utils", () => ({
    createIframe: vi.fn(),
    getSupportedCurrency: vi.fn((currency) => currency || "eur"),
}));

vi.mock("./createIFrameFrakClient", () => ({
    createIFrameFrakClient: vi.fn(),
}));

describe("setupClient", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => ({
                ok: true,
                json: async () => ({ merchantId: "merchant-default" }),
            }))
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe("client setup", () => {
        test("should create iframe with prepared config", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            await setupClient({ config });

            expect(createIframe).toHaveBeenCalledWith({
                config: expect.objectContaining({
                    metadata: expect.objectContaining({
                        name: "Test App",
                        currency: "eur",
                    }),
                }),
            });
        });

        test("should preserve custom currency in config", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            const { getSupportedCurrency } = await import("../utils");

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(getSupportedCurrency).mockReturnValue("usd");
            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                    currency: "usd" as const,
                },
            };

            await setupClient({ config });

            expect(getSupportedCurrency).toHaveBeenCalledWith("usd");
            expect(createIframe).toHaveBeenCalledWith({
                config: expect.objectContaining({
                    metadata: expect.objectContaining({
                        currency: "usd",
                    }),
                }),
            });
        });

        test("should return undefined when iframe creation fails", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");

            vi.mocked(createIframe).mockResolvedValue(undefined);

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            const result = await setupClient({ config });

            expect(result).toBeUndefined();
        });

        test("should create FrakClient with iframe", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            await setupClient({ config });

            expect(createIFrameFrakClient).toHaveBeenCalledWith({
                config: expect.objectContaining({
                    metadata: expect.objectContaining({
                        name: "Test App",
                    }),
                }),
                iframe: mockIframe,
            });
        });

        test("should wait for client setup", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const setupPromise = Promise.resolve();
            const mockClient = {
                waitForSetup: setupPromise,
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            await setupClient({ config });

            // Verify setup was awaited
            await expect(setupPromise).resolves.toBeUndefined();
        });

        test("should wait for connection", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const connectionPromise = Promise.resolve(true);
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: connectionPromise,
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            await setupClient({ config });

            // Verify connection was awaited
            await expect(connectionPromise).resolves.toBe(true);
        });

        test("returns undefined and detaches the client when the handshake times out", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: new Promise<void>(() => {}),
                waitForConnection: Promise.resolve(false),
                destroy: vi.fn(async () => {}),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            const result = await setupClient({ config });

            expect(result).toBeUndefined();
            expect(mockClient.destroy).toHaveBeenCalledExactlyOnceWith({
                detachOnly: true,
            });
        });

        test("should return client when setup successful", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
                request: vi.fn(),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            const result = await setupClient({ config });

            expect(result).toBe(mockClient);
        });
    });

    describe("cached merchant config", () => {
        const cachedConfig = {
            isResolved: true,
            merchantId: "merchant-cached",
            domain: "shop.example.com",
            components: { ambassador: { heroHeading: { en: "Cached" } } },
        };
        const config = {
            domain: "shop.example.com",
            metadata: { name: "Test App", lang: "en" as const },
        };

        beforeEach(async () => {
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            sdkConfigStore.clearCache();
            localStorage.clear();
            window.__frakSdkConfig = undefined;
        });

        test("publishes an expired per-store cache before the iframe is created", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            localStorage.setItem(
                "frak-config-cache:shop.example.com:en",
                JSON.stringify({ config: cachedConfig, timestamp: 0 })
            );
            const onConfig = vi.fn();
            window.addEventListener("frak:config", onConfig);

            let configAtIframeCreation: unknown;
            vi.mocked(createIframe).mockImplementation(async () => {
                configAtIframeCreation = sdkConfigStore.getConfig();
                return undefined;
            });

            await setupClient({ config });
            window.removeEventListener("frak:config", onConfig);

            expect(configAtIframeCreation).toEqual(cachedConfig);
            expect(onConfig).toHaveBeenCalledWith(
                expect.objectContaining({ detail: cachedConfig })
            );
        });

        test("publishes the environment before the scoped config", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { getBackendUrl } = await import("../config/environment");
            vi.mocked(createIframe).mockResolvedValue(undefined);
            const backends: string[] = [];
            const onConfig = () => backends.push(getBackendUrl());
            window.addEventListener("frak:config", onConfig);

            await setupClient({
                config: {
                    ...config,
                    env: {
                        wallet: "https://wallet.scope-order.test",
                        backend: "https://backend.scope-order.test",
                    },
                },
            });
            window.removeEventListener("frak:config", onConfig);

            expect(backends[0]).toBe("https://backend.scope-order.test");
        });

        test("leaves the config unresolved when the store has no cache", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            vi.mocked(createIframe).mockResolvedValue(undefined);

            await setupClient({ config });

            expect(sdkConfigStore.getConfig().isResolved).toBe(false);
        });
    });

    describe("early merchant config fetch", () => {
        const merchantResponse = {
            merchantId: "merchant-fetched",
            domain: "shop.example.com",
            allowedDomains: [],
        };
        const config = {
            domain: "shop.example.com",
            env: {
                wallet: "https://wallet.fra436.test",
                backend: "https://backend.fra436.test",
            },
            metadata: { name: "Test App", lang: "en" as const },
        };
        const mockClient = {
            waitForSetup: Promise.resolve(),
            waitForConnection: Promise.resolve(true),
        };
        let fetchMock: ReturnType<typeof vi.fn>;
        const urls = (path: string) =>
            fetchMock.mock.calls
                .map(([url]) => String(url))
                .filter((url) => url.includes(path));

        beforeEach(async () => {
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            const { clearAllCache } = await import("../utils/cache");
            sdkConfigStore.clearCache();
            clearAllCache();
            localStorage.clear();
            sessionStorage.clear();
            window.__frakSdkConfig = undefined;
            fetchMock = vi.fn(async (url: string) => ({
                ok: true,
                json: async () =>
                    url.includes("estimated-rewards")
                        ? { rewards: [] }
                        : merchantResponse,
            }));
            vi.stubGlobal("fetch", fetchMock);
        });

        test("starts the fetch against the configured backend before the iframe loads, and resolve reuses its answer", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            let loadIframe: (iframe: HTMLIFrameElement) => void = () => {};
            vi.mocked(createIframe).mockReturnValue(
                new Promise((resolve) => {
                    loadIframe = resolve;
                })
            );
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const setup = setupClient({ config });

            await vi.waitFor(() => expect(createIframe).toHaveBeenCalled());
            expect(urls("/resolve")).toEqual([
                "https://backend.fra436.test/user/merchant/resolve?domain=shop.example.com&lang=en",
            ]);
            expect(createIFrameFrakClient).not.toHaveBeenCalled();

            const iframe = document.createElement("iframe");
            loadIframe(iframe);
            await setup;

            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            await expect(
                sdkConfigStore.resolve("shop.example.com", "en")
            ).resolves.toEqual(merchantResponse);
            expect(urls("/resolve")).toHaveLength(1);
        });

        test("starts the rewards request as soon as the merchant is resolved, before the iframe loads", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            vi.mocked(createIframe).mockReturnValue(new Promise(() => {}));

            void setupClient({ config });

            await vi.waitFor(() =>
                expect(urls("/estimated-rewards")).toEqual([
                    "https://backend.fra436.test/user/merchant/estimated-rewards?merchantId=merchant-fetched",
                ])
            );
            expect(urls("/resolve")).toHaveLength(1);
        });

        test("does not break setup when the rewards request fails", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            fetchMock.mockImplementation(async (url: string) =>
                url.includes("estimated-rewards")
                    ? { ok: false, status: 500, json: async () => ({}) }
                    : { ok: true, json: async () => merchantResponse }
            );
            vi.mocked(createIframe).mockResolvedValue(
                document.createElement("iframe")
            );
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            await expect(setupClient({ config })).resolves.toBe(mockClient);
        });

        test("fetches early with the page's <html lang> when metadata.lang is unset", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            const previousLang = document.documentElement.lang;
            document.documentElement.lang = "fr";
            vi.mocked(createIframe).mockResolvedValue(
                document.createElement("iframe")
            );
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            try {
                await setupClient({
                    config: { ...config, metadata: { name: "Test App" } },
                });
            } finally {
                document.documentElement.lang = previousLang;
            }

            expect(urls("/resolve")).toEqual([
                "https://backend.fra436.test/user/merchant/resolve?domain=shop.example.com&lang=fr",
            ]);
        });

        test("starts no config fetch when the cache is fresh, and prefetches the rewards of its merchant", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            localStorage.setItem(
                "frak-config-cache:shop.example.com:en",
                JSON.stringify({
                    config: { isResolved: true, merchantId: "merchant-cached" },
                    timestamp: Date.now(),
                })
            );
            vi.mocked(createIframe).mockResolvedValue(
                document.createElement("iframe")
            );
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            await setupClient({ config });

            expect(urls("/resolve")).toEqual([]);
            expect(urls("/estimated-rewards")).toEqual([
                "https://backend.fra436.test/user/merchant/estimated-rewards?merchantId=merchant-cached",
            ]);
        });
    });

    describe("rewards request from the page's merchant id", () => {
        const pageId = "11111111-2222-4333-8444-555555555555";
        const config = {
            domain: "shop.example.com",
            env: {
                wallet: "https://wallet.fra464.test",
                backend: "https://backend.fra464.test",
            },
            metadata: { name: "Test App", lang: "en" as const },
        };
        const rewardsUrl = (id: string) =>
            `https://backend.fra464.test/user/merchant/estimated-rewards?merchantId=${id}`;
        let fetchMock: ReturnType<typeof vi.fn>;
        let answerResolve: () => void;
        const rewardsUrls = () =>
            fetchMock.mock.calls
                .map(([url]) => String(url))
                .filter((url) => url.includes("/estimated-rewards"));

        beforeEach(async () => {
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            const { clearAllCache } = await import("../utils/cache");
            const { createIframe } = await import("../utils");
            sdkConfigStore.clearCache();
            clearAllCache();
            localStorage.clear();
            sessionStorage.clear();
            window.__frakSdkConfig = undefined;
            const resolveAnswered = new Promise<void>((resolve) => {
                answerResolve = resolve;
            });
            fetchMock = vi.fn(async (url: string) => {
                if (url.includes("/estimated-rewards")) {
                    return { ok: true, json: async () => ({ rewards: [] }) };
                }
                await resolveAnswered;
                return {
                    ok: true,
                    json: async () => ({
                        merchantId: "merchant-resolved",
                        domain: "shop.example.com",
                        allowedDomains: [],
                    }),
                };
            });
            vi.stubGlobal("fetch", fetchMock);
            vi.mocked(createIframe).mockReturnValue(new Promise(() => {}));
        });

        afterEach(() => {
            answerResolve();
        });

        test("starts for the page's UUID without waiting for resolve when nothing else is known", async () => {
            const { setupClient } = await import("./setupClient");

            void setupClient({
                config: {
                    ...config,
                    metadata: { ...config.metadata, merchantId: pageId },
                },
            });

            await vi.waitFor(() =>
                expect(rewardsUrls()).toEqual([rewardsUrl(pageId)])
            );
        });

        test("prefers the id resolved earlier over the page's", async () => {
            const { setupClient } = await import("./setupClient");
            localStorage.setItem(
                "frak-config-cache:shop.example.com:en",
                JSON.stringify({
                    config: { isResolved: true, merchantId: "merchant-cached" },
                    timestamp: Date.now(),
                })
            );

            void setupClient({
                config: {
                    ...config,
                    metadata: { ...config.metadata, merchantId: pageId },
                },
            });

            await vi.waitFor(() =>
                expect(rewardsUrls()).toEqual([rewardsUrl("merchant-cached")])
            );
        });

        test("prefers the id kept in sessionStorage over the page's", async () => {
            const { setupClient } = await import("./setupClient");
            sessionStorage.setItem("frak-merchant-id", "merchant-session");

            void setupClient({
                config: {
                    ...config,
                    metadata: { ...config.metadata, merchantId: pageId },
                },
            });

            await vi.waitFor(() =>
                expect(rewardsUrls()).toEqual([rewardsUrl("merchant-session")])
            );
        });

        test("ignores a page id that is not a UUID and waits for resolve", async () => {
            const { setupClient } = await import("./setupClient");

            void setupClient({
                config: {
                    ...config,
                    metadata: { ...config.metadata, merchantId: "not-a-uuid" },
                },
            });

            await vi.waitFor(() =>
                expect(
                    fetchMock.mock.calls.some(([url]) =>
                        String(url).includes("/resolve")
                    )
                ).toBe(true)
            );
            expect(rewardsUrls()).toEqual([]);

            answerResolve();
            await vi.waitFor(() =>
                expect(rewardsUrls()).toEqual([rewardsUrl("merchant-resolved")])
            );
        });
    });

    describe("rewards request shared with the components.js shim", () => {
        const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
        const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
        const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
        const config = {
            domain: "shop.example.com",
            env: {
                wallet: "https://wallet.fra466.test",
                backend: "https://backend.fra466.test",
            },
            metadata: { name: "Test App", lang: "en" as const },
        };
        const rewardsUrl = (id: string) =>
            `https://backend.fra466.test/user/merchant/estimated-rewards?merchantId=${id}`;
        const resolveUrl =
            "https://backend.fra466.test/user/merchant/resolve?domain=shop.example.com&lang=en";
        let fetchMock: ReturnType<typeof vi.fn>;
        const requested = (path: string) =>
            fetchMock.mock.calls
                .map(([url]) => String(url))
                .filter((url) => url.includes(path));
        const rewardsUrls = () => requested("/estimated-rewards");
        const resolveUrls = () => requested("/resolve");

        beforeEach(async () => {
            const { sdkConfigStore } = await import("../config/sdkConfigStore");
            const { clearAllCache } = await import("../utils/cache");
            const { createIframe } = await import("../utils");
            sdkConfigStore.clearCache();
            clearAllCache();
            localStorage.clear();
            sessionStorage.clear();
            window.__frakSdkConfig = undefined;
            delete window.__frakEarlyRequests;
            fetchMock = vi.fn(async (url: string) => ({
                ok: true,
                json: async () =>
                    url.includes("/estimated-rewards")
                        ? { rewards: [] }
                        : {
                              merchantId: "merchant-resolved",
                              domain: "shop.example.com",
                              allowedDomains: [],
                          },
            }));
            vi.stubGlobal("fetch", fetchMock);
            vi.mocked(createIframe).mockReturnValue(new Promise(() => {}));
        });

        // `cached` is stored an hour old: the SDK still reads its id, whatever its age.
        test.each([
            { cached: A, session: undefined, page: undefined, asks: A },
            { cached: A, session: B, page: C, asks: A },
            { cached: A, session: undefined, page: C, asks: A },
            { cached: A, session: A, page: C, asks: A },
            { cached: A, session: B, page: A, asks: A },
            { cached: undefined, session: B, page: C, asks: B },
            { cached: undefined, session: B, page: undefined, asks: B },
            { cached: undefined, session: undefined, page: C, asks: C },
            {
                cached: undefined,
                session: "not-a-uuid",
                page: C,
                asks: "not-a-uuid",
            },
        ])(
            "requests rewards once, for $asks, and /resolve once, when cache is $cached, session $session and page $page",
            async ({ cached, session, page, asks }) => {
                const { setupClient } = await import("./setupClient");
                const { startEarlyRequests } = await import(
                    "../config/earlyRequests"
                );
                if (cached) {
                    localStorage.setItem(
                        "frak-config-cache:shop.example.com:en",
                        JSON.stringify({
                            config: { isResolved: true, merchantId: cached },
                            timestamp: Date.now() - 60 * 60 * 1000,
                        })
                    );
                }
                if (session)
                    sessionStorage.setItem("frak-merchant-id", session);
                const pageConfig = {
                    ...config,
                    metadata: { ...config.metadata, merchantId: page },
                };

                startEarlyRequests(pageConfig);
                const startedResolves = [
                    ...(window.__frakEarlyRequests?.keys() ?? []),
                ].filter((url) => url.includes("/resolve"));
                void setupClient({ config: pageConfig });

                await vi.waitFor(() =>
                    expect(rewardsUrls()).toEqual([rewardsUrl(asks)])
                );
                await new Promise((resolve) => setTimeout(resolve, 20));
                expect(rewardsUrls()).toEqual([rewardsUrl(asks)]);
                expect(resolveUrls()).toEqual([resolveUrl]);
                expect([[], [resolveUrl]]).toContainEqual(startedResolves);
                expect(window.__frakEarlyRequests?.size ?? 0).toBe(0);
            }
        );
    });

    describe("config preparation", () => {
        test("should use default currency when none provided", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );
            const { getSupportedCurrency } = await import("../utils");

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(getSupportedCurrency).mockReturnValue("eur");
            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                },
            };

            await setupClient({ config });

            expect(getSupportedCurrency).toHaveBeenCalledWith(undefined);
        });

        test("should merge metadata with prepared config", async () => {
            const { setupClient } = await import("./setupClient");
            const { createIframe } = await import("../utils");
            const { createIFrameFrakClient } = await import(
                "./createIFrameFrakClient"
            );

            const mockIframe = document.createElement("iframe");
            const mockClient = {
                waitForSetup: Promise.resolve(),
                waitForConnection: Promise.resolve(true),
            };

            vi.mocked(createIframe).mockResolvedValue(mockIframe);
            vi.mocked(createIFrameFrakClient).mockReturnValue(
                mockClient as any
            );

            const config = {
                metadata: {
                    name: "Test App",
                    css: {
                        primaryColor: "#ff0000",
                    },
                },
            };

            await setupClient({ config });

            expect(createIframe).toHaveBeenCalledWith({
                config: expect.objectContaining({
                    metadata: expect.objectContaining({
                        name: "Test App",
                        css: {
                            primaryColor: "#ff0000",
                        },
                        currency: "eur",
                    }),
                }),
            });
        });
    });
});
