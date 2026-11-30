import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PostHogEvent } from "./postHogClient";

const clientId = vi.hoisted(() => ({
    value: "sdk-client-id" as string | undefined,
}));
vi.mock("../../config/clientId", () => ({
    getClientId: () => clientId.value,
}));

async function loadModule() {
    vi.resetModules();
    return import("./sdkAnalytics");
}

describe("sdkAnalytics", () => {
    let fetchMock: ReturnType<typeof vi.fn>;
    const sentEvents = (): PostHogEvent[] =>
        fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body).batch);

    beforeEach(() => {
        vi.useFakeTimers();
        fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
        vi.stubGlobal("fetch", fetchMock);
        vi.stubEnv("POSTHOG_HOST", "https://e.example");
        vi.stubEnv("POSTHOG_TOKEN", "phc_test");
        vi.stubEnv("SDK_VERSION", "9.9.9");
        window.sessionStorage.clear();
        clientId.value = "sdk-client-id";
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it("is undefined when the build carries no PostHog project", async () => {
        vi.stubEnv("POSTHOG_TOKEN", undefined);
        const { getSdkAnalytics, acquireSdkAnalytics } = await loadModule();

        expect(getSdkAnalytics()).toBeUndefined();
        expect(acquireSdkAnalytics().analytics).toBeUndefined();
    });

    it("sends personless events keyed on the client id, in its own session", async () => {
        const { getSdkAnalytics } = await loadModule();
        const analytics = getSdkAnalytics();

        analytics?.capture("sdk_initialized");
        vi.advanceTimersByTime(2_000);

        expect(fetchMock).toHaveBeenCalledWith(
            "https://e.example/batch/",
            expect.anything()
        );
        const [event] = sentEvents();
        expect(event?.distinct_id).toBe("sdk-client-id");
        expect(event?.properties).toMatchObject({
            sdk_version: "9.9.9",
            $process_person_profile: false,
            $session_id: analytics?.sessionId,
        });
        expect(event?.properties).not.toHaveProperty("$lib");
        expect(window.sessionStorage.getItem("frak_sdk_session")).toContain(
            analytics?.sessionId
        );
    });

    it("never identifies", async () => {
        const { getSdkAnalytics } = await loadModule();
        const analytics = getSdkAnalytics();

        analytics?.identify("identity-group");

        expect(analytics?.isIdentified).toBe(false);
        expect(analytics?.distinctId).toBe("sdk-client-id");
    });

    it("keeps one random id for the page until the client id resolves", async () => {
        clientId.value = undefined;
        const { getSdkAnalytics } = await loadModule();
        const analytics = getSdkAnalytics();

        const fallback = analytics?.distinctId;
        expect(fallback).toBeTruthy();
        expect(analytics?.distinctId).toBe(fallback);

        clientId.value = "late-client-id";
        expect(analytics?.distinctId).toBe("late-client-id");
    });

    it("shares one client and closes it after the last release", async () => {
        const { getSdkAnalytics, acquireSdkAnalytics } = await loadModule();
        const first = acquireSdkAnalytics();
        const second = acquireSdkAnalytics();
        expect(first.analytics).toBe(second.analytics);
        expect(getSdkAnalytics()).toBe(first.analytics);

        first.release();
        first.release();
        expect(getSdkAnalytics()).toBe(first.analytics);

        const removeListener = vi.spyOn(window, "removeEventListener");
        first.analytics?.capture("pending");
        second.release();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(removeListener).toHaveBeenCalledWith(
            "pagehide",
            expect.any(Function)
        );
        removeListener.mockRestore();

        const next = acquireSdkAnalytics();
        expect(next.analytics).not.toBe(first.analytics);
        expect(next.analytics?.sessionId).toBe(first.analytics?.sessionId);
        next.release();
    });
});
