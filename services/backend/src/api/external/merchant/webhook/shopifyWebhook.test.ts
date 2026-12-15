import { afterEach, describe, expect, it, vi } from "vitest";

const { upsertPurchase } = vi.hoisted(() => ({ upsertPurchase: vi.fn() }));

vi.mock("../../../../orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: { purchaseWebhook: { upsertPurchase } },
    },
}));
vi.mock("./resolveAndVerifyWebhook", () => ({
    resolveAndVerifyWebhook: vi.fn(async () => ({
        merchantId: "merchant-1",
        webhook: { id: "webhook-1" },
    })),
}));

import { merchantApi } from "..";
import { isSupportedShopifyApiVersion } from "./shopifyWebhook";

describe("isSupportedShopifyApiVersion", () => {
    it.each(["2024-10", "2025-04", "2026-04", "2026-07", "2026-10"])(
        "accepts %s",
        (version) => {
            expect(isSupportedShopifyApiVersion(version)).toBe(true);
        }
    );

    it.each(["2024-07", "unstable", "", undefined])("rejects %s", (version) => {
        expect(isSupportedShopifyApiVersion(version)).toBe(false);
    });
});

describe("shopify order webhook", () => {
    const order = (
        customer: { id: number } | null,
        financial_status = "paid"
    ) => ({
        id: 1001,
        total_price: "42.00",
        currency: "EUR",
        financial_status,
        created_at: "2026-12-14T15:00:00Z",
        customer,
        token: "order-token",
        checkout_token: "checkout-token",
        line_items: [
            {
                product_id: 7,
                quantity: 1,
                price: "42.00",
                name: "Crème",
                title: "Crème",
            },
        ],
        note_attributes: [{ name: "_frak-client-id", value: "client-1" }],
    });

    const post = (body: object) =>
        merchantApi.handle(
            new Request(
                "http://localhost/merchant/merchant-1/webhook/shopify",
                {
                    method: "POST",
                    headers: {
                        "content-type": "text/plain",
                        "x-shopify-hmac-sha256": "signature",
                        "x-shopify-api-version": "2025-04",
                        "x-shopify-order-id": "1001",
                        "x-shopify-shop-domain": "shop.myshopify.com",
                        "x-shopify-topic": "orders/updated",
                    },
                    body: JSON.stringify(body),
                }
            )
        );

    afterEach(() => {
        upsertPurchase.mockReset();
    });

    it("records an order that has no customer, keeping its client id", async () => {
        const res = await post(order(null));

        expect(res.status).toBe(200);
        expect(upsertPurchase).toHaveBeenCalledOnce();
        expect(upsertPurchase.mock.calls[0]?.[0]).toMatchObject({
            purchase: { externalId: "1001", externalCustomerId: "" },
            clientId: "client-1",
        });
    });

    it("passes on the refund of an order that has no customer", async () => {
        await post(order(null, "refunded"));

        expect(upsertPurchase.mock.calls[0]?.[0]).toMatchObject({
            purchase: { externalId: "1001", status: "refunded" },
        });
    });

    it("records an order that has a customer", async () => {
        const res = await post(order({ id: 555 }));

        expect(res.status).toBe(200);
        expect(upsertPurchase).toHaveBeenCalledOnce();
        expect(upsertPurchase.mock.calls[0]?.[0]).toMatchObject({
            purchase: { externalId: "1001", externalCustomerId: "555" },
            clientId: "client-1",
        });
    });
});
