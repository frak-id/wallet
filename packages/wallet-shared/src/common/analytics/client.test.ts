import type { PostHogEvent, PostHogProperties } from "@frak-labs/core-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fakePostHog = await vi.hoisted(
    () => import("../../test/fakePostHogClient")
);
vi.mock("@frak-labs/core-sdk", fakePostHog.mockCoreSdk);
const created = fakePostHog.createdClients;

async function load() {
    vi.resetModules();
    const client = await import("./client");
    const anonymousId = await import("./anonymousId");
    return { ...client, ...anonymousId };
}

const SDK_SESSION = "0190d6a4-2f5b-7c3e-9a1d-3b4c5d6e7f80";

function event(properties: PostHogProperties): PostHogEvent {
    return {
        event: "test",
        distinct_id: "anon",
        uuid: "uuid",
        timestamp: "now",
        properties,
    };
}

describe("analytics client", () => {
    fakePostHog.usePostHogStage();

    beforeEach(() => {
        window.localStorage.clear();
    });

    describe("pre-init buffer", () => {
        it("replays events captured before the client exists, after the init props", async () => {
            const { capture, startAnalyticsClient } = await load();
            capture("early_event", { step: 1 });
            expect(created).toHaveLength(0);

            startAnalyticsClient("wallet");
            const [client] = created;
            expect(client.capture).toHaveBeenCalledWith("early_event", {
                step: 1,
            });
            expect(client.register).toHaveBeenCalledWith(
                expect.objectContaining({ surface: "wallet", isIframe: false })
            );
            expect(client.register.mock.invocationCallOrder[0]).toBeLessThan(
                client.capture.mock.invocationCallOrder[0]
            );
        });

        it("keeps at most 100 operations", async () => {
            const { capture, startAnalyticsClient } = await load();
            for (let i = 0; i < 150; i++) capture("early_event");
            startAnalyticsClient("wallet");
            expect(created[0].capture).toHaveBeenCalledTimes(100);
        });

        it("captures directly once started", async () => {
            const { capture, startAnalyticsClient } = await load();
            startAnalyticsClient("wallet");
            capture("late_event");
            expect(created[0].capture).toHaveBeenCalledWith(
                "late_event",
                undefined
            );
        });

        it("does nothing without a PostHog stage", async () => {
            vi.stubEnv("POSTHOG_HOST", undefined);
            const { capture, startAnalyticsClient, isAnalyticsEnabled } =
                await load();
            capture("early_event");
            startAnalyticsClient("wallet");
            expect(isAnalyticsEnabled()).toBe(false);
            expect(created).toHaveLength(0);
        });

        it("creates a single client", async () => {
            const { startAnalyticsClient } = await load();
            startAnalyticsClient("wallet");
            startAnalyticsClient("wallet");
            expect(created).toHaveLength(1);
        });
    });

    describe("surface options", () => {
        it("wallet: install id, own session, persisted identity, pageleave", async () => {
            window.localStorage.setItem("frak_analytics_install_id", "install");
            const { startAnalyticsClient, rememberHostAnonymousId } =
                await load();
            rememberHostAnonymousId("host");
            startAnalyticsClient("wallet");
            const { options } = created[0];
            expect(options.anonymousId()).toBe("install");
            expect(options.session).toEqual({
                storageKey: "frak_analytics_session",
            });
            expect(options.identityStorageKey).toBe(
                "frak_analytics_distinct_id"
            );
            expect(options.linkStorageKey).toBe("frak_analytics_links");
            expect(options.pageleave).toBe(true);
            expect(options.host).toBe("https://e.test");
            expect(options.token).toBe("phc_test");
        });

        it("wallet_standalone: host device id, own session, pageleave", async () => {
            const { startAnalyticsClient, rememberHostAnonymousId } =
                await load();
            rememberHostAnonymousId("device-id");
            startAnalyticsClient("wallet_standalone");
            const { options } = created[0];
            expect(options.anonymousId()).toBe("device-id");
            expect(options.session).toEqual({
                storageKey: "frak_analytics_session",
            });
            expect(options.identityStorageKey).toBeUndefined();
            expect(options.linkStorageKey).toBe("frak_analytics_links");
            expect(options.pageleave).toBe(true);
        });

        it("listener: host id, the SDK's session over its own tab session, no pageleave", async () => {
            const {
                startAnalyticsClient,
                rememberHostAnonymousId,
                rememberHostSessionId,
            } = await load();
            rememberHostAnonymousId("sdk-client");
            startAnalyticsClient("listener");
            const { options } = created[0];
            expect(options.anonymousId()).toBe("sdk-client");
            expect(options.pageleave).toBe(false);
            expect(options.identityStorageKey).toBeUndefined();
            expect(options.linkStorageKey).toBe("frak_analytics_links");
            expect(options.session.storageKey).toBe("frak_analytics_session");
            expect(created[0].sessionId).toBe("own-session");

            rememberHostSessionId(SDK_SESSION);
            expect(created[0].sessionId).toBe(SDK_SESSION);
        });

        it.each([["not-a-uuid"], ["é"], [`${SDK_SESSION}\r\nx: y`]])(
            "keeps its own session over a host session id %j that is not a UUID",
            async (hostSessionId) => {
                const { startAnalyticsClient, rememberHostSessionId } =
                    await load();
                startAnalyticsClient("listener");
                rememberHostSessionId(hostSessionId);
                expect(created[0].sessionId).toBe("own-session");
            }
        );
    });

    describe("beforeSend", () => {
        it.each([
            ["tauri://localhost/wallet?tab=1#top"],
            ["http://tauri.localhost/wallet?tab=1#top"],
            ["https://tauri.localhost/wallet?tab=1#top"],
        ])("rewrites %s to the public wallet origin", async (tauriUrl) => {
            const { rewriteEvent } = await load();
            const { properties } = rewriteEvent(
                event({
                    $current_url: tauriUrl,
                    $host: "localhost",
                    $pathname: "/wallet",
                    $referrer: "tauri://localhost/history",
                    $referring_domain: "localhost",
                })
            );
            expect(properties).toMatchObject({
                $current_url: "https://wallet-test.frak.id/wallet?tab=1#top",
                $host: "wallet-test.frak.id",
                $pathname: "/wallet",
                $referrer: "https://wallet-test.frak.id/history",
                $referring_domain: "wallet-test.frak.id",
            });
        });

        it("leaves web URLs and look-alike hosts untouched", async () => {
            const { rewriteEvent } = await load();
            const properties = {
                $current_url: "https://tauri.localhost.evil.com/x",
                $host: "tauri.localhost.evil.com",
                $referrer: "$direct",
            };
            expect(rewriteEvent(event({ ...properties })).properties).toEqual(
                properties
            );
        });
    });
});
