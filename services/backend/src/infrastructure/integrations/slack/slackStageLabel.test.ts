import { afterEach, describe, expect, it, vi } from "vitest";

async function labelWith(inProd: boolean) {
    vi.resetModules();
    vi.doMock("@frak-labs/app-essentials", () => ({
        isRunningInProd: inProd,
    }));
    const { slackStageLabel } = await import("./slackStageLabel");
    return slackStageLabel();
}

describe("slackStageLabel", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.doUnmock("@frak-labs/app-essentials");
    });

    it("is undefined in production", async () => {
        vi.stubEnv("STAGE", "prod");

        expect(await labelWith(true)).toBeUndefined();
    });

    it("names the stage outside production", async () => {
        vi.stubEnv("STAGE", "gcp-staging");

        expect(await labelWith(false)).toBe("gcp-staging");
    });

    it("falls back to local when no stage is set", async () => {
        vi.stubEnv("STAGE", undefined);

        expect(await labelWith(false)).toBe("local");
    });
});
