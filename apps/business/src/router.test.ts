import { describe, expect, it, vi } from "vitest";

const { captureRouteError } = vi.hoisted(() => ({
    captureRouteError: vi.fn(),
}));

vi.mock("@/module/common/utils/analytics", () => ({ captureRouteError }));
vi.mock("./routeTree.gen", async () => {
    const { createRootRoute } = await import("@tanstack/react-router");
    return { routeTree: createRootRoute() };
});

describe("getRouter", () => {
    it("reports what any route error boundary catches", async () => {
        const { getRouter } = await import("./router");

        expect(getRouter().options.defaultOnCatch).toBe(captureRouteError);
    });
});
