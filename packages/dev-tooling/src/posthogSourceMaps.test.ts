import { existsSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postHogSourceMaps } from "./posthogSourceMaps.ts";

const upload = vi.hoisted(() => ({ fails: false }));
vi.mock("@posthog/rollup-plugin", () => ({
    default: () => ({
        name: "posthog-rollup-plugin",
        writeBundle: {
            sequential: true,
            handler: async () => {
                if (upload.fails) throw new Error("Command failed with code 1");
            },
        },
    }),
}));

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

    it("keeps building when the upload fails, without shipping the hidden maps", async () => {
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
        vi.spyOn(console, "warn").mockImplementation(() => {});
        upload.fails = true;
        const dir = await mkdtemp(join(tmpdir(), "posthog-maps-"));
        await writeFile(join(dir, "a.js"), "");
        await writeFile(join(dir, "a.js.map"), "{}");
        const [plugin] = postHogSourceMaps({ ...options, stage: "dev" });
        const hook = plugin?.writeBundle;
        const handler = typeof hook === "function" ? hook : hook?.handler;

        await expect(
            handler?.call(
                {} as never,
                { dir } as never,
                {
                    "a.js": { type: "chunk" },
                } as never
            )
        ).resolves.toBeUndefined();

        expect(existsSync(join(dir, "a.js"))).toBe(true);
        expect(existsSync(join(dir, "a.js.map"))).toBe(false);
    });
});
