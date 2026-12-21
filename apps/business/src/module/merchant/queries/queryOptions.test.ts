import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const { merchantGet } = vi.hoisted(() => ({ merchantGet: vi.fn() }));

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: { merchant: () => ({ get: merchantGet }) },
}));

vi.mock("@/stores/authStore", () => ({
    useAuthStore: { getState: () => ({ token: "real-token" }) },
}));

import { merchantQueryOptions } from "./queryOptions";

function fetchMerchant(detail: Record<string, unknown>) {
    merchantGet.mockResolvedValue({
        data: { id: "m1", domain: "shop.example.com", ...detail },
        error: null,
    });
    return new QueryClient().fetchQuery(merchantQueryOptions("m1", false));
}

describe("merchantQueryOptions explorerHiddenAt", () => {
    it("keeps the date Frak hid the merchant at", async () => {
        const merchant = await fetchMerchant({
            explorerHiddenAt: "2026-03-12T10:30:00.000Z",
        });

        expect(merchant.explorerHiddenAt).toBe("2026-03-12T10:30:00.000Z");
    });

    it("reads a backend that predates the field as not hidden", async () => {
        const merchant = await fetchMerchant({});

        expect(merchant.explorerHiddenAt).toBeNull();
    });
});
