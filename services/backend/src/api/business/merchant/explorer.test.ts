import { Elysia } from "elysia";
import { describe, expect, it, vi } from "vitest";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";

const updateExplorer = vi.fn();

vi.mock("../../../orchestration", () => ({
    OrchestrationContext: {
        orchestrators: {
            explorer: {
                updateExplorer: (...args: unknown[]) => updateExplorer(...args),
            },
        },
    },
}));

vi.mock("../middleware/session", () => ({
    businessSessionContext: new Elysia({ name: "test-session" }).macro({
        requireMerchantAccess: () => ({}),
    }),
}));

import { merchantExplorerRoutes } from "./explorer";

function put(body: unknown) {
    return merchantExplorerRoutes.handle(
        new Request(`http://localhost/${MERCHANT_ID}/explorer`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
        })
    );
}

describe("PUT /:merchantId/explorer", () => {
    it("hands the new config to the explorer orchestrator, which owns the cache invalidation", async () => {
        updateExplorer.mockResolvedValue({ id: MERCHANT_ID });
        const config = { heroImageUrl: "https://cdn.example.com/a.jpg" };

        await put({ config });

        expect(updateExplorer).toHaveBeenCalledWith(MERCHANT_ID, {
            config,
            enabled: undefined,
        });
    });

    it("hands a visibility change to the explorer orchestrator", async () => {
        updateExplorer.mockResolvedValue(null);

        await put({ enabled: true });

        expect(updateExplorer).toHaveBeenCalledWith(MERCHANT_ID, {
            config: undefined,
            enabled: true,
        });
    });
});
