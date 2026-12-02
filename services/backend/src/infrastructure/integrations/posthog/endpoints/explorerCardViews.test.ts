import { describe, expect, it, vi } from "vitest";
import {
    parseExplorerCardViewRows,
    queryExplorerCardViews,
} from "./explorerCardViews";

const { runPostHogEndpoint } = vi.hoisted(() => ({
    runPostHogEndpoint: vi.fn(),
}));

vi.mock("./client", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./client")>()),
    runPostHogEndpoint,
}));

describe("queryExplorerCardViews", () => {
    it("returns null when the endpoint run failed", async () => {
        runPostHogEndpoint.mockResolvedValue(null);

        expect(await queryExplorerCardViews()).toBe(null);
    });

    it("returns an empty map when the endpoint has no rows", async () => {
        runPostHogEndpoint.mockResolvedValue({ columns: [], results: [] });

        expect(await queryExplorerCardViews()).toEqual(new Map());
        expect(runPostHogEndpoint).toHaveBeenCalledWith(
            expect.objectContaining({ name: "explorer_card_views" }),
            {},
            { attemptTimeoutMs: 5_000 }
        );
    });
});

describe("parseExplorerCardViewRows", () => {
    it("maps merchant ids to their view count", () => {
        const views = parseExplorerCardViewRows([
            { merchant_id: "m1", views: 12 },
            { merchant_id: "m2", views: "3" },
        ]);

        expect(Object.fromEntries(views)).toEqual({ m1: 12, m2: 3 });
    });

    it("skips rows without a merchant id", () => {
        const views = parseExplorerCardViewRows([
            { merchant_id: "", views: 4 },
            { merchant_id: null, views: 4 },
        ]);

        expect(views.size).toBe(0);
    });
});
