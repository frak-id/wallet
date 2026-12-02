import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { infraMetrics } from "../../../telemetry/infraMetrics";
import { runPostHogEndpoint } from "./client";
import {
    campaignOverviewEndpoint,
    explorerCardViewsEndpoint,
} from "./definitions";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
    });
}

describe("runPostHogEndpoint", () => {
    beforeEach(() => {
        vi.stubGlobal("fetch", fetchMock);
        vi.stubEnv("POSTHOG_API_HOST", "https://eu.posthog.test/");
        vi.stubEnv("POSTHOG_PROJECT_ID", "364280");
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx_test");
    });

    afterEach(() => {
        fetchMock.mockReset();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it("posts the variables to the endpoint's run route with the personal key", async () => {
        let sent: { url: string; auth: string | null; body: unknown } = {
            url: "",
            auth: null,
            body: null,
        };
        fetchMock.mockImplementation(async (input, init) => {
            const request = new Request(input, init);
            sent = {
                url: request.url,
                auth: request.headers.get("authorization"),
                body: await request.json(),
            };
            return jsonResponse({
                columns: ["merchant_id"],
                results: [["m1"]],
            });
        });

        const result = await runPostHogEndpoint(campaignOverviewEndpoint, {
            merchant_id: "m1",
            current_from: "2026-11-01 00:00:00",
            current_to: "2026-12-01 00:00:00",
            previous_from: "2026-10-01 00:00:00",
            previous_to: "2026-11-01 00:00:00",
        });

        expect(result).toEqual({ columns: ["merchant_id"], results: [["m1"]] });
        expect(sent).toEqual({
            url: "https://eu.posthog.test/api/environments/364280/endpoints/campaign_overview_analytics/run",
            auth: "Bearer phx_test",
            body: { variables: expect.objectContaining({ merchant_id: "m1" }) },
        });
    });

    it("returns null without calling PostHog when the key is missing", async () => {
        vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");

        expect(await runPostHogEndpoint(explorerCardViewsEndpoint, {})).toBe(
            null
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("returns null on an HTTP error", async () => {
        fetchMock.mockResolvedValue(jsonResponse({ detail: "boom" }, 500));

        expect(await runPostHogEndpoint(explorerCardViewsEndpoint, {})).toBe(
            null
        );
    });

    it("retries a 429 once, then returns null", async () => {
        fetchMock.mockImplementation(async () =>
            jsonResponse({ detail: "Too many concurrent requests" }, 429)
        );

        expect(await runPostHogEndpoint(explorerCardViewsEndpoint, {})).toBe(
            null
        );
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("caps a Retry-After wait at the attempt timeout", async () => {
        fetchMock.mockImplementation(
            async () =>
                new Response("{}", {
                    status: 429,
                    headers: { "retry-after": "120" },
                })
        );
        const startedAt = Date.now();

        expect(
            await runPostHogEndpoint(
                explorerCardViewsEndpoint,
                {},
                { attemptTimeoutMs: 50 }
            )
        ).toBe(null);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(Date.now() - startedAt).toBeLessThan(2_000);
    });

    it("returns null when the body has no rows", async () => {
        fetchMock.mockResolvedValue(jsonResponse({ detail: "ok" }));

        expect(await runPostHogEndpoint(explorerCardViewsEndpoint, {})).toBe(
            null
        );
    });

    it("returns null without calling PostHog when the API host is missing", async () => {
        vi.stubEnv("POSTHOG_API_HOST", "");

        expect(await runPostHogEndpoint(explorerCardViewsEndpoint, {})).toBe(
            null
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("gives up an attempt after its timeout", async () => {
        fetchMock.mockImplementation(() => new Promise(() => undefined));

        expect(
            await runPostHogEndpoint(
                explorerCardViewsEndpoint,
                {},
                { attemptTimeoutMs: 20 }
            )
        ).toBe(null);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["config", () => vi.stubEnv("POSTHOG_PROJECT_ID", "")],
        ["http", () => fetchMock.mockResolvedValue(jsonResponse({}, 500))],
        [
            "shape",
            () => fetchMock.mockResolvedValue(jsonResponse({ detail: "ok" })),
        ],
    ] as const)(
        "counts a %s failure for the endpoint",
        async (kind, arrange) => {
            const failure = vi.spyOn(infraMetrics, "posthogEndpointFailure");
            arrange();

            await runPostHogEndpoint(explorerCardViewsEndpoint, {});

            expect(failure).toHaveBeenCalledWith("explorer_card_views", kind);
            failure.mockRestore();
        }
    );
});
