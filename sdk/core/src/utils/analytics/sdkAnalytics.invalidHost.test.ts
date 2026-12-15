/**
 * @vitest-environment-options {"url": "https://browser-persona.invalid/"}
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("sdkAnalytics on a reserved .invalid host", () => {
    beforeEach(() => {
        vi.stubEnv("POSTHOG_HOST", "https://e.example");
        vi.stubEnv("POSTHOG_TOKEN", "phc_test");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("builds no analytics client", async () => {
        vi.resetModules();
        const { getSdkAnalytics, acquireSdkAnalytics } = await import(
            "./sdkAnalytics"
        );

        expect(window.location.hostname).toBe("browser-persona.invalid");
        expect(getSdkAnalytics()).toBeUndefined();
        expect(acquireSdkAnalytics().analytics).toBeUndefined();
    });
});
