import type { PostHogClientOptions } from "@frak-labs/core-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeClient = {
    options: PostHogClientOptions;
    capture: ReturnType<typeof vi.fn>;
    capturePageview: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
};

const { created } = vi.hoisted(() => ({ created: [] as FakeClient[] }));

vi.mock("@frak-labs/core-sdk", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@frak-labs/core-sdk")>()),
    createPostHogClient: (options: PostHogClientOptions) => {
        const client = {
            options,
            capture: vi.fn(),
            capturePageview: vi.fn(),
            register: vi.fn(),
        };
        created.push(client);
        return client;
    },
}));

async function load() {
    vi.resetModules();
    return import("./analytics");
}

describe("business analytics", () => {
    beforeEach(() => {
        created.length = 0;
        window.localStorage.clear();
        vi.stubEnv("BUSINESS_POSTHOG_HOST", "https://e.test");
        vi.stubEnv("BUSINESS_POSTHOG_TOKEN", "phc_test");
    });

    afterEach(() => {
        vi.stubEnv("BUSINESS_POSTHOG_HOST", undefined);
        vi.stubEnv("BUSINESS_POSTHOG_TOKEN", undefined);
    });

    it("does nothing without a PostHog stage", async () => {
        vi.stubEnv("BUSINESS_POSTHOG_TOKEN", undefined);
        const { initBusinessAnalytics, captureBusinessPageview } = await load();
        expect(initBusinessAnalytics()).toBeUndefined();
        captureBusinessPageview();
        expect(created).toHaveLength(0);
    });

    it("creates one personless client with its own session and pageleave", async () => {
        const { initBusinessAnalytics } = await load();
        const client = initBusinessAnalytics();
        expect(initBusinessAnalytics()).toBe(client);
        expect(created).toHaveLength(1);

        const { options } = created[0];
        expect(options).toMatchObject({
            host: "https://e.test",
            token: "phc_test",
            personless: true,
            pageleave: true,
            session: { storageKey: "frak_business_analytics_session" },
        });
        expect(created[0].register).toHaveBeenCalledWith({
            surface: "business",
            app_version: process.env.APP_VERSION,
        });
    });

    it("keeps a stable per-browser anonymous id", async () => {
        const { initBusinessAnalytics } = await load();
        initBusinessAnalytics();
        const id = created[0].options.anonymousId();
        expect(id).toMatch(/.+/);
        expect(created[0].options.anonymousId()).toBe(id);
        expect(window.localStorage.getItem("frak_business_analytics_id")).toBe(
            id
        );
    });

    it("captures a pageview on demand", async () => {
        const { initBusinessAnalytics, captureBusinessPageview } = await load();
        initBusinessAnalytics();
        captureBusinessPageview();
        expect(created[0].capturePageview).toHaveBeenCalledTimes(1);
    });

    it("reports a route boundary error as a handled $exception", async () => {
        const { initBusinessAnalytics, captureRouteError } = await load();
        initBusinessAnalytics();

        captureRouteError(new Error("loader exploded"));

        await vi.waitFor(() =>
            expect(created[0].capture).toHaveBeenCalledWith(
                "$exception",
                expect.objectContaining({
                    source: "error_boundary",
                    $exception_list: [
                        expect.objectContaining({
                            value: "loader exploded",
                            mechanism: expect.objectContaining({
                                handled: true,
                            }),
                        }),
                    ],
                })
            )
        );
    });

    it("drops a route boundary error without a client", async () => {
        vi.stubEnv("BUSINESS_POSTHOG_TOKEN", undefined);
        const { initBusinessAnalytics, captureRouteError } = await load();
        initBusinessAnalytics();

        expect(() => captureRouteError(new Error("x"))).not.toThrow();
        expect(created).toHaveLength(0);
    });

    it("reports unhandled rejections as $exception", async () => {
        const { initBusinessAnalytics } = await load();
        initBusinessAnalytics();
        const rejection = new Event("unhandledrejection");
        Object.assign(rejection, { reason: new Error("lost promise") });
        window.dispatchEvent(rejection);

        await vi.waitFor(() =>
            expect(created[0].capture).toHaveBeenCalledWith(
                "$exception",
                expect.objectContaining({
                    source: "unhandled_rejection",
                    $exception_level: "error",
                    $exception_list: [
                        expect.objectContaining({
                            value: "lost promise",
                            mechanism: expect.objectContaining({
                                handled: false,
                            }),
                        }),
                    ],
                })
            )
        );
    });
});
