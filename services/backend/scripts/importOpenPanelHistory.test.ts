import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    assertProjectToken,
    fetchOpenPanelEvents,
    fetchPostHogTimestamps,
    IMPORTED_EVENTS,
    isAlreadyInPostHog,
    type OpenPanelEvent,
    toPostHogEvent,
} from "./importOpenPanelHistory";

const fetchMock = vi.fn<typeof fetch>();

const config = {
    apiHost: "https://eu.posthog.test/",
    projectId: "376252",
    personalApiKey: "phx_test",
};

const CREATED_AT = "2025-06-01T10:00:00.000Z";
const AT = Date.parse(CREATED_AT);

function projectResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status });
}

function openPanelEvent(
    overrides: Partial<OpenPanelEvent> = {}
): OpenPanelEvent {
    return {
        id: "e1",
        name: "sharing_link_shared",
        deviceId: "device-1",
        profileId: null,
        createdAt: CREATED_AT,
        ...overrides,
    };
}

beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
});

describe("assertProjectToken", () => {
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

describe("toPostHogEvent", () => {
    it("keys the event on the OpenPanel profile, else the device", () => {
        expect(
            toPostHogEvent(openPanelEvent({ profileId: "0xAbC" })).distinct_id
        ).toBe("0xAbC");
        expect(toPostHogEvent(openPanelEvent()).distinct_id).toBe("device-1");
    });

    it("keeps only the allow-listed, non-empty properties, personless and without geoip", () => {
        const { properties } = toPostHogEvent(
            openPanelEvent({
                properties: {
                    merchant_id: "m1",
                    wallet: "0xabc",
                    source: "",
                    modal: null,
                    email: "a@b.test",
                    __path: "/x?sso=jwt",
                },
            })
        );

        expect(properties).toEqual({
            imported_from: "openpanel",
            $process_person_profile: false,
            $geoip_disable: true,
            merchant_id: "m1",
            wallet: "0xabc",
        });
    });

    it("maps the device, os, browser and url, and keeps the OpenPanel id", () => {
        const event = toPostHogEvent(
            openPanelEvent({
                device: "mobile",
                os: "iOS",
                browser: "Safari",
                origin: "https://wallet.frak.id",
                path: "/sharing",
            })
        );

        expect(event).toMatchObject({
            event: "sharing_link_shared",
            uuid: "e1",
            timestamp: CREATED_AT,
            properties: {
                $device_type: "Mobile",
                $os: "iOS",
                $browser: "Safari",
                $pathname: "/sharing",
                $current_url: "https://wallet.frak.id/sharing",
            },
        });
    });

    it("drops a device type PostHog does not know", () => {
        const { properties } = toPostHogEvent(
            openPanelEvent({ device: "smarttv" })
        );
        expect(properties).not.toHaveProperty("$device_type");
    });
});

describe("isAlreadyInPostHog", () => {
    it("matches the profile or the device within 10 s, case-insensitively", () => {
        const seen = new Map([["sharing_link_shared|0xabc", [AT + 9_000]]]);

        expect(
            isAlreadyInPostHog(openPanelEvent({ profileId: "0xABC" }), seen)
        ).toBe(true);
    });

    it("ignores another event name and anything outside the window", () => {
        const seen = new Map([
            ["sharing_link_shared|device-1", [AT + 11_000]],
            ["sharing_link_copied|device-1", [AT]],
        ]);

        expect(isAlreadyInPostHog(openPanelEvent(), seen)).toBe(false);
    });

    it("lets one PostHog event dedupe a single OpenPanel event", () => {
        const seen = new Map([["sharing_link_shared|device-1", [AT]]]);

        expect(isAlreadyInPostHog(openPanelEvent(), seen)).toBe(true);
        expect(isAlreadyInPostHog(openPanelEvent({ id: "e2" }), seen)).toBe(
            false
        );
    });

    it("pairs each event of a burst with its closest copy", () => {
        const seen = new Map([
            ["sharing_link_shared|device-1", [AT, AT + 8_000, AT + 16_000]],
        ]);
        const at = (offset: number) =>
            openPanelEvent({ createdAt: new Date(AT + offset).toISOString() });

        expect(
            [8_000, 16_000, 0].map((offset) =>
                isAlreadyInPostHog(at(offset), seen)
            )
        ).toEqual([true, true, true]);
    });

    it("looks under the id it imports with before the device id", () => {
        const seen = new Map([
            ["sharing_link_shared|0xabc", [AT]],
            ["sharing_link_shared|device-1", [AT + 2_000]],
        ]);

        expect(
            isAlreadyInPostHog(openPanelEvent({ profileId: "0xABC" }), seen)
        ).toBe(true);
        expect(
            isAlreadyInPostHog(
                openPanelEvent({
                    createdAt: new Date(AT + 2_000).toISOString(),
                }),
                seen
            )
        ).toBe(true);
    });
});

describe("fetchPostHogTimestamps", () => {
    it("reads the imported events since the date, grouped by event and lowercased id", async () => {
        fetchMock.mockResolvedValue(
            projectResponse({
                results: [
                    ["sharing_link_shared", "0xABC", 100],
                    ["sharing_link_shared", "0xabc", 200],
                ],
            })
        );

        const seen = await fetchPostHogTimestamps(config, new Date(AT));

        expect(seen.get("sharing_link_shared|0xabc")).toEqual([
            100_000, 200_000,
        ]);
        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(url).toBe("https://eu.posthog.test/api/projects/376252/query/");
        const { query, refresh } = JSON.parse(String(init?.body));
        expect(refresh).toBe("force_blocking");
        expect(query.query).toContain(
            `event IN (${IMPORTED_EVENTS.map((name) => `'${name}'`).join(", ")})`
        );
        expect(query.values).toEqual({ since: "2025-06-01 10:00:00" });
    });

    it("refuses a result at the row cap, which would make the dedupe partial", async () => {
        fetchMock.mockResolvedValue(
            projectResponse({
                results: Array.from({ length: 50_000 }, () => ["e", "d", 1]),
            })
        );

        await expect(
            fetchPostHogTimestamps(config, new Date(AT))
        ).rejects.toThrow("row cap");
    });

    it("throws on a failed query", async () => {
        fetchMock.mockResolvedValue(projectResponse({ detail: "bad" }, 400));

        await expect(
            fetchPostHogTimestamps(config, new Date(AT))
        ).rejects.toThrow("PostHog query → 400");
    });
});

describe("fetchOpenPanelEvents", () => {
    const openPanel = {
        apiUrl: "https://op.test/",
        clientId: "client",
        clientSecret: "secret",
        projectId: "wallet",
    };

    it("reads every page with the client credentials", async () => {
        fetchMock
            .mockResolvedValueOnce(
                projectResponse({
                    meta: { pages: 2 },
                    data: [openPanelEvent()],
                })
            )
            .mockResolvedValueOnce(
                projectResponse({
                    meta: { pages: 2 },
                    data: [openPanelEvent({ id: "e2" })],
                })
            );

        const events = await fetchOpenPanelEvents(
            openPanel,
            "sharing_link_shared"
        );

        expect(events.map((event) => event.id)).toEqual(["e1", "e2"]);
        const [url, init] = fetchMock.mock.calls[1] ?? [];
        expect(String(url)).toMatch(/^https:\/\/op\.test\/export\/events\?/);
        expect(String(url)).toContain("page=2");
        expect(new Headers(init?.headers).get("openpanel-client-secret")).toBe(
            "secret"
        );
    });

    it("stops on an empty page even if more are announced", async () => {
        fetchMock.mockResolvedValue(
            projectResponse({ meta: { pages: 5 }, data: [] })
        );

        await expect(
            fetchOpenPanelEvents(openPanel, "sharing_link_shared")
        ).resolves.toEqual([]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("throws on a failed page", async () => {
        fetchMock.mockResolvedValue(projectResponse({}, 401));

        await expect(
            fetchOpenPanelEvents(openPanel, "sharing_link_shared")
        ).rejects.toThrow("OpenPanel sharing_link_shared page 1 → 401");
    });
});
