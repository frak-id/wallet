import { Elysia } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { upsertPurchase, trackedProvider, hasSubscriptionOrder } = vi.hoisted(
    () => ({
        upsertPurchase: vi.fn(),
        trackedProvider: vi.fn(),
        hasSubscriptionOrder: vi.fn(),
    })
);

vi.mock("./resolveAndVerifyWebhook", () => ({
    resolveAndVerifyWebhook: vi.fn(async () => ({
        merchantId: "merchant-1",
        webhook: { id: 7 },
    })),
}));
vi.mock("../../../../domain/purchases/context", () => ({
    PurchasesContext: {
        services: { subscriptionConnection: { trackedProvider } },
        repositories: { purchase: { hasSubscriptionOrder } },
    },
}));
vi.mock("../../../../orchestration/context", () => ({
    OrchestrationContext: {
        orchestrators: { purchaseWebhook: { upsertPurchase } },
    },
}));

import { isSupportedShopifyApiVersion, shopifyWebhook } from "./shopifyWebhook";

const ORDER_ID = 4_242;

function order(over: Record<string, unknown> = {}) {
    return {
        id: ORDER_ID,
        total_price: "20.00",
        currency: "EUR",
        financial_status: "paid",
        created_at: "2026-11-20T10:00:00+01:00",
        source_name: "web",
        customer: { id: 99 },
        token: "token-1",
        line_items: [
            {
                product_id: 1,
                quantity: 1,
                price: "20.00",
                name: "Coffee",
                title: "Coffee",
            },
        ],
        note_attributes: [],
        ...over,
    };
}

const app = new Elysia().group("/:merchantId/webhook", (group) =>
    group.use(shopifyWebhook)
);

function deliver(body: Record<string, unknown>) {
    return app.handle(
        new Request(
            "http://localhost/9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e/webhook/shopify",
            {
                method: "POST",
                headers: {
                    "content-type": "text/plain",
                    "x-shopify-hmac-sha256": "signature",
                    "x-shopify-api-version": "2026-10",
                    "x-shopify-order-id": String(ORDER_ID),
                    "x-shopify-shop-domain": "shop.myshopify.com",
                    "x-shopify-topic": "orders/updated",
                },
                body: JSON.stringify(body),
            }
        )
    );
}

function upserted() {
    const [params] = upsertPurchase.mock.calls[0] ?? [];
    if (!params) throw new Error("upsertPurchase was never called");
    return params;
}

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

describe("POST /shopify", () => {
    beforeEach(() => {
        upsertPurchase.mockReset();
        trackedProvider.mockReset();
        hasSubscriptionOrder.mockReset();
        hasSubscriptionOrder.mockResolvedValue(false);
    });

    it.each([
        ["without a provider", null],
        ["with a provider", "recharge"],
    ])(
        "skips attribution of a subscription_contract_checkout_one order %s",
        async (_, provider) => {
            trackedProvider.mockReturnValue(provider);

            const response = await deliver(
                order({ source_name: "subscription_contract_checkout_one" })
            );

            expect(await response.text()).toBe("ok");
            expect(upserted().skipAttribution).toBe(true);
        }
    );

    it("queues a recurring-order tag for the provider without skipping attribution, naming the signal", async () => {
        trackedProvider.mockReturnValue("recharge");

        await deliver(order({ tags: "Subscription Recurring Order" }));

        expect(upserted()).toMatchObject({
            skipAttribution: false,
            subscriptionSignal: "recurring_order_tag",
            purchase: {
                subscription: {
                    state: "pending",
                    candidate: "possible_renewal",
                },
            },
        });
    });

    it("stores the Shopify created_at as the purchase orderedAt", async () => {
        trackedProvider.mockReturnValue(null);

        await deliver(order({ created_at: "2026-11-20T10:00:00+01:00" }));

        expect(upserted().purchase.orderedAt).toEqual(
            new Date("2026-11-20T09:00:00Z")
        );
    });

    it("stores no orderedAt when Shopify sends an unparseable created_at", async () => {
        trackedProvider.mockReturnValue(null);

        await deliver(order({ created_at: "not a date" }));

        expect(upserted().purchase.orderedAt).toBeUndefined();
    });

    it("reads the client id from the cart note attributes", async () => {
        trackedProvider.mockReturnValue(null);

        await deliver(
            order({
                note_attributes: [
                    null,
                    { name: 12, value: "x" },
                    { name: "_frak-client-id", value: "client-1" },
                ],
            })
        );

        expect(upserted().clientId).toBe("client-1");
    });

    it("stores an order whose line discounts and taxes are of another shape", async () => {
        trackedProvider.mockReturnValue(null);
        const [line] = order().line_items as Record<string, unknown>[];

        const response = await deliver(
            order({
                line_items: [
                    { ...line, discount_allocations: {}, tax_lines: [null] },
                ],
            })
        );

        expect(await response.text()).toBe("ok");
        expect(upsertPurchase).toHaveBeenCalledTimes(1);
    });

    it("records an order that has a customer", async () => {
        trackedProvider.mockReturnValue(null);

        const response = await deliver(order());

        expect(response.status).toBe(200);
        expect(upserted().purchase).toMatchObject({
            externalId: String(ORDER_ID),
            externalCustomerId: "99",
        });
    });

    it("records an order that has no customer, keeping its client id", async () => {
        trackedProvider.mockReturnValue(null);

        const response = await deliver(
            order({
                customer: null,
                note_attributes: [
                    { name: "_frak-client-id", value: "client-1" },
                ],
            })
        );

        expect(response.status).toBe(200);
        expect(upserted()).toMatchObject({
            purchase: {
                externalId: String(ORDER_ID),
                externalCustomerId: "",
            },
            clientId: "client-1",
        });
    });

    it("passes on the refund of an order that has no customer", async () => {
        trackedProvider.mockReturnValue(null);

        await deliver(order({ customer: null, financial_status: "refunded" }));

        expect(upserted().purchase).toMatchObject({
            externalId: String(ORDER_ID),
            status: "refunded",
        });
    });

    it("records an order whose customer id is not a number or text, with no customer id", async () => {
        trackedProvider.mockReturnValue(null);

        const response = await deliver(
            order({ customer: { id: { toString: null } } })
        );

        expect(await response.text()).toBe("ok");
        expect(upserted().purchase.externalCustomerId).toBe("");
    });

    it("never treats an order without a customer as a known subscriber's", async () => {
        trackedProvider.mockReturnValue("recharge");
        hasSubscriptionOrder.mockResolvedValue(true);

        await deliver(order({ customer: null }));

        expect(hasSubscriptionOrder).not.toHaveBeenCalled();
        expect(upserted().purchase.subscription).toBeUndefined();
    });

    it.each([
        ["text", "_frak-client-id"],
        ["an object", { name: "_frak-client-id", value: "client-1" }],
        [
            "a client id that is not text",
            [{ name: "_frak-client-id", value: 7 }],
        ],
    ])(
        "stores an order whose note attributes are %s, with no client id",
        async (_case, note_attributes) => {
            trackedProvider.mockReturnValue("recharge");

            const response = await deliver(order({ note_attributes }));

            expect(await response.text()).toBe("ok");
            expect(upserted().clientId).toBeUndefined();
        }
    );

    it("attributes an ordinary web order", async () => {
        trackedProvider.mockReturnValue(null);

        await deliver(order());

        expect(upserted().skipAttribution).toBe(false);
    });
});
