import { EdenFetchError } from "@elysiajs/eden";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fakePostHog = await vi.hoisted(
    () => import("../../test/fakePostHogClient")
);
vi.mock("@frak-labs/core-sdk", fakePostHog.mockCoreSdk);
const created = fakePostHog.createdClients;

async function load() {
    vi.resetModules();
    const { recordError } = await import("./recordError");
    const { startAnalyticsClient } = await import("./client");
    return { recordError, startAnalyticsClient };
}

async function started() {
    const loaded = await load();
    loaded.startAnalyticsClient("wallet");
    return loaded;
}

async function exceptionPayload() {
    await vi.waitFor(() =>
        expect(created[0].capture).toHaveBeenCalledWith(
            "$exception",
            expect.anything()
        )
    );
    expect(created[0].capture).toHaveBeenCalledTimes(1);
    return created[0].capture.mock.calls[0][1];
}

describe("recordError", () => {
    fakePostHog.usePostHogStage();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("captures $exception with source, release, platform and context", async () => {
        const { recordError } = await started();
        recordError(new Error("boom"), {
            source: "bootstrap",
            context: { stage: "launch_cover" },
        });

        const payload = await exceptionPayload();
        expect(payload).toMatchObject({
            source: "bootstrap",
            release: process.env.APP_VERSION,
            isTauri: false,
            platform: "web",
            stage: "launch_cover",
            $exception_level: "error",
        });
        expect(payload.$exception_list[0]).toMatchObject({
            type: "Error",
            value: "boom",
            mechanism: { handled: true },
        });
        expect(payload).not.toHaveProperty("http_status");
        expect(payload).not.toHaveProperty("error_code");
    });

    it("defaults the source to manual and logs to the console", async () => {
        const { recordError } = await started();
        recordError(new Error("boom"));
        expect(console.error).toHaveBeenCalledWith(
            "[recordError:manual]",
            expect.any(Error),
            undefined
        );
        expect((await exceptionPayload()).source).toBe("manual");
    });

    it("marks global handler errors as unhandled", async () => {
        const { recordError } = await started();
        recordError(new Error("boom"), { source: "window_error" });
        const payload = await exceptionPayload();
        expect(payload.$exception_list[0].mechanism.handled).toBe(false);
    });

    it("reports the backend message, code and status for a JSON error body", async () => {
        const { recordError } = await started();
        const body = {
            success: false,
            code: "PROOF_INVALID",
            error: "Proof rejected",
        };
        recordError(new EdenFetchError(403, body), { source: "manual" });

        const payload = await exceptionPayload();
        expect(payload.$exception_list[0].value).toBe("Proof rejected");
        expect(payload.error_code).toBe("PROOF_INVALID");
        expect(payload.http_status).toBe(403);
    });

    it("falls back to the code when the body has no error text", async () => {
        const { recordError } = await started();
        recordError(new EdenFetchError(400, { code: "ONLY_CODE" }));

        const payload = await exceptionPayload();
        expect(payload.$exception_list[0].value).toBe("ONLY_CODE");
        expect(payload.error_code).toBe("ONLY_CODE");
    });

    it("never reports the rejected input from a validation body", async () => {
        const { recordError } = await started();
        const body = {
            type: "validation",
            on: "body",
            found: { iban: "FR7630006000011234567890189" },
        };
        recordError(new EdenFetchError(422, body));

        const payload = await exceptionPayload();
        expect(payload.$exception_list[0].value).toBe("HTTP 422");
        expect(payload.http_status).toBe(422);
        expect(JSON.stringify(payload)).not.toContain(
            "FR7630006000011234567890189"
        );
    });

    it("keeps a text body message and adds the status", async () => {
        const { recordError } = await started();
        recordError(new EdenFetchError(429, "Too Many Requests"));

        const payload = await exceptionPayload();
        expect(payload.$exception_list[0].value).toBe("Too Many Requests");
        expect(payload.http_status).toBe(429);
        expect(payload).not.toHaveProperty("error_code");
    });

    it("buffers an error raised before init", async () => {
        const { recordError, startAnalyticsClient } = await load();
        recordError(new Error("early"));
        await new Promise((resolve) => setTimeout(resolve, 50));
        startAnalyticsClient("wallet");

        expect((await exceptionPayload()).$exception_list[0].value).toBe(
            "early"
        );
    });

    it("sends nothing without analytics", async () => {
        vi.stubEnv("POSTHOG_HOST", undefined);
        const { recordError } = await started();
        recordError(new Error("boom"));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(created).toHaveLength(0);
        expect(console.error).toHaveBeenCalled();
    });
});
