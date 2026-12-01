import { afterEach, describe, expect, it, vi } from "vitest";
import { postHogSourceMaps } from "./posthogSourceMaps.ts";

const options = { releaseName: "frak-wallet", releaseVersion: "1.0.0" };

describe("postHogSourceMaps", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("adds no plugin without POSTHOG_PERSONAL_API_KEY", () => {
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
        vi.stubEnv("SST_RESOURCE_POSTHOG_PERSONAL_API_KEY", "");
        expect(postHogSourceMaps({ ...options, stage: "production" })).toEqual(
            []
        );
    });

    it("adds no plugin without a stage", () => {
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
        vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(postHogSourceMaps({ ...options, stage: undefined })).toEqual([]);
    });

    it("adds a build-only upload plugin when the key comes from sst shell", () => {
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
        vi.stubEnv(
            "SST_RESOURCE_POSTHOG_PERSONAL_API_KEY",
            JSON.stringify({ value: "phx_test" })
        );
        const plugins = postHogSourceMaps({ ...options, stage: "dev" });
        expect(plugins).toHaveLength(1);
        expect(plugins[0]).toMatchObject({
            name: "posthog-rollup-plugin",
            apply: "build",
        });
    });
});
