import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertProjectToken } from "./importOpenPanelHistory";

const fetchMock = vi.fn<typeof fetch>();

const config = {
    apiHost: "https://eu.posthog.test/",
    projectId: "376252",
    personalApiKey: "phx_test",
};

function projectResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status });
}

describe("assertProjectToken", () => {
    beforeEach(() => {
        vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
        fetchMock.mockReset();
        vi.unstubAllGlobals();
    });

    it("reads the project with the personal key and accepts its own token", async () => {
        fetchMock.mockResolvedValue(projectResponse({ api_token: "phc_dev" }));

        await expect(
            assertProjectToken(config, "phc_dev")
        ).resolves.toBeUndefined();
        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(url).toBe("https://eu.posthog.test/api/projects/376252/");
        expect(new Headers(init?.headers).get("authorization")).toBe(
            "Bearer phx_test"
        );
    });

    it("refuses a token from another project", async () => {
        fetchMock.mockResolvedValue(projectResponse({ api_token: "phc_dev" }));

        await expect(assertProjectToken(config, "phc_prod")).rejects.toThrow(
            "POSTHOG_TOKEN is not the token of project 376252"
        );
    });

    it("refuses when the project cannot be read", async () => {
        fetchMock.mockResolvedValue(projectResponse({ detail: "no" }, 403));

        await expect(assertProjectToken(config, "phc_dev")).rejects.toThrow(
            "PostHog project 376252 → 403"
        );
    });
});
