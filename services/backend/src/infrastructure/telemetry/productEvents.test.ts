import { afterEach, describe, expect, it, vi } from "vitest";

const { capture, getPostHog } = vi.hoisted(() => {
    const capture = vi.fn();
    return {
        capture,
        getPostHog: vi.fn<() => { capture: typeof capture } | null>(),
    };
});

vi.mock("../integrations/posthog/client", () => ({ getPostHog }));

vi.mock("@backend-infrastructure/external/logger", () => ({
    log: { warn: vi.fn() },
}));

async function freshProductEvents(client: { capture: typeof capture } | null) {
    getPostHog.mockReturnValue(client);
    vi.resetModules();
    return (await import("./productEvents")).productEvents;
}

describe("productEvents.track", () => {
    afterEach(() => {
        capture.mockReset();
    });

    it("sends nothing without a PostHog client", async () => {
        const productEvents = await freshProductEvents(null);

        productEvents.track("instagram_follow_verified", "group-1", {});

        expect(capture).not.toHaveBeenCalled();
    });

    it("captures on the identity group's person", async () => {
        const productEvents = await freshProductEvents({ capture });

        productEvents.track("game_joined", "group-1", {
            game_id: "game-1",
            source: "game_code",
            newcomer: true,
        });

        expect(capture).toHaveBeenCalledWith({
            distinctId: "group-1",
            event: "game_joined",
            properties: {
                game_id: "game-1",
                source: "game_code",
                newcomer: true,
                identity_group_id: "group-1",
                source_surface: "backend",
            },
        });
    });

    it("sends a personless backend event without a group", async () => {
        const productEvents = await freshProductEvents({ capture });

        productEvents.track("game_draw_run", null, {
            game_id: "game-1",
            candidates: 3,
        });

        expect(capture).toHaveBeenCalledWith({
            distinctId: "backend",
            event: "game_draw_run",
            properties: {
                game_id: "game-1",
                candidates: 3,
                source_surface: "backend",
            },
            options: { process_person_profile: false },
        });
    });

    it("swallows a failed send", async () => {
        const productEvents = await freshProductEvents({ capture });
        capture.mockImplementation(() => {
            throw new Error("down");
        });

        expect(() =>
            productEvents.track("instagram_follow_verified", "group-1", {})
        ).not.toThrow();
        expect(capture).toHaveBeenCalled();
    });
});
