import type {
    RechargeClient,
    RechargeOrder,
} from "@backend-infrastructure/integrations/recharge";
import { describe, expect, it, vi } from "vitest";
import { RechargeSubscriptionResolver } from "./RechargeSubscriptionResolver";
import {
    type ResolvedSubscriptionOrder,
    SubscriptionAuthError,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "./types";

vi.mock("@backend-infrastructure/external/logger", () => ({
    log: { warn: vi.fn() },
}));

const TOKEN = "recharge-token";
const SHOPIFY_ID = "5551234";

const subscriptionLine = {
    purchase_item_id: 98765,
    purchase_item_type: "subscription",
};

const threeMonthPrepaid = {
    id: 98765,
    order_interval_frequency: 1,
    charge_interval_frequency: 3,
};

const checkoutOrder: RechargeOrder = {
    id: 1234567,
    type: "checkout",
    is_prepaid: false,
    subtotal_price: "27.00",
    currency: "eur",
    charge: { id: 555 },
    external_order_id: { ecommerce: SHOPIFY_ID },
    line_items: [subscriptionLine],
};

const renewalOrder: RechargeOrder = { ...checkoutOrder, type: "recurring" };

const prepaidCheckout: RechargeOrder = {
    ...checkoutOrder,
    is_prepaid: true,
    subtotal_price: "81.00",
    include: { subscriptions: [threeMonthPrepaid] },
};

type ClientStub = Partial<Record<keyof RechargeClient, unknown>>;

function makeResolver(client: ClientStub) {
    return new RechargeSubscriptionResolver({
        checkToken: vi.fn(),
        findOrdersByExternalIds: vi.fn(),
        findOrdersByChargeId: vi.fn(),
        ...client,
    } as unknown as RechargeClient);
}

/** Recharge's answer: the given orders, grouped by the Shopify id they name. */
const found = (...orders: RechargeOrder[]) => {
    const byShopifyId = new Map<string, RechargeOrder[]>();
    for (const order of orders) {
        const id = String(order.external_order_id?.ecommerce);
        byShopifyId.set(id, [...(byShopifyId.get(id) ?? []), order]);
    }
    return {
        findOrdersByExternalIds: vi
            .fn()
            .mockResolvedValue({ kind: "found", value: byShopifyId }),
    };
};

const ref = (
    over: Partial<SubscriptionOrderRef> = {}
): SubscriptionOrderRef => ({
    externalId: SHOPIFY_ID,
    currencyCode: "EUR",
    isChargeCounted: vi.fn().mockResolvedValue(false),
    ...over,
});

async function answerFor(
    resolver: RechargeSubscriptionResolver,
    order: SubscriptionOrderRef = ref()
) {
    const answers = await resolver.resolveBatch([order], TOKEN, {
        requests: 0,
    });
    return answers.get(order.externalId);
}

const resolvedAs = (order: Partial<ResolvedSubscriptionOrder>) => ({
    outcome: "resolved",
    order: expect.objectContaining(order),
});

describe("RechargeSubscriptionResolver", () => {
    it("reads a monthly checkout as one cycle on the discounted subtotal", async () => {
        const resolver = makeResolver(found(checkoutOrder));

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "resolved",
            order: {
                kind: "checkout",
                providerSubscriptionIds: ["98765"],
                chargeIds: ["555"],
                cyclesCovered: 1,
                merchandiseAmount: 27,
            },
        });
    });

    it("asks Recharge for every order of the batch in one lookup", async () => {
        const client = found(checkoutOrder);
        const scope = { signal: new AbortController().signal, requests: 0 };

        await makeResolver(client).resolveBatch(
            [ref(), ref({ externalId: "5551235" })],
            TOKEN,
            scope
        );

        expect(client.findOrdersByExternalIds).toHaveBeenCalledOnce();
        expect(client.findOrdersByExternalIds).toHaveBeenCalledWith(
            [SHOPIFY_ID, "5551235"],
            TOKEN,
            scope
        );
    });

    it("answers each Shopify order of a batch from its own Recharge orders", async () => {
        const resolver = makeResolver(
            found(checkoutOrder, {
                ...renewalOrder,
                id: 2,
                subtotal_price: "13.00",
                external_order_id: { ecommerce: "5551235" },
            })
        );

        const answers = await resolver.resolveBatch(
            [ref(), ref({ externalId: "5551235" }), ref({ externalId: "9" })],
            TOKEN,
            { requests: 0 }
        );

        expect(Object.fromEntries(answers)).toEqual({
            [SHOPIFY_ID]: resolvedAs({
                kind: "checkout",
                merchandiseAmount: 27,
            }),
            "5551235": resolvedAs({
                kind: "renewal",
                merchandiseAmount: 13,
            }),
            "9": { outcome: "unknown" },
        });
    });

    it("reads a recurring order as a renewal", async () => {
        const resolver = makeResolver(found(renewalOrder));

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "renewal", cyclesCovered: 1 })
        );
    });

    it("keeps a fully discounted renewal at 0 so it is not counted", async () => {
        const resolver = makeResolver(
            found({ ...renewalOrder, subtotal_price: "0.00" })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "renewal", merchandiseAmount: 0 })
        );
    });

    it("counts one cycle per interval a prepaid charge pays for, from the inline subscription", async () => {
        const resolver = makeResolver(found(prepaidCheckout));

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({
                kind: "checkout",
                cyclesCovered: 3,
                merchandiseAmount: 81,
            })
        );
    });

    it.each([
        ["no inline subscriptions", { include: null }],
        [
            "not the order's subscription inline",
            { include: { subscriptions: [{ ...threeMonthPrepaid, id: 1 }] } },
        ],
        [
            "no charge interval",
            {
                include: {
                    subscriptions: [
                        {
                            ...threeMonthPrepaid,
                            charge_interval_frequency: null,
                        },
                    ],
                },
            },
        ],
        [
            "a charge interval that is not a multiple of the order interval",
            {
                include: {
                    subscriptions: [
                        {
                            ...threeMonthPrepaid,
                            order_interval_frequency: 2,
                            charge_interval_frequency: 3,
                        },
                    ],
                },
            },
        ],
    ])(
        "retries a prepaid order with %s instead of counting one cycle",
        async (_case, over) => {
            const resolver = makeResolver(
                found({ ...prepaidCheckout, ...over })
            );

            await expect(answerFor(resolver)).resolves.toEqual({
                outcome: "incomplete",
            });
        }
    );

    it("answers none for an order without a subscription line", async () => {
        const resolver = makeResolver(
            found({
                ...checkoutOrder,
                line_items: [
                    { ...subscriptionLine, purchase_item_type: "onetime" },
                ],
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "none" })
        );
    });

    it("answers unknown for an order Recharge does not hold yet", async () => {
        const resolver = makeResolver(found());

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "unknown",
        });
    });

    it.each([
        ["the provider cannot be reached", "unavailable"],
        ["the lookup was truncated", "truncated"],
    ])("raises an unavailable error when %s", async (_case, kind) => {
        const resolver = makeResolver({
            findOrdersByExternalIds: vi.fn().mockResolvedValue({ kind }),
        });

        await expect(answerFor(resolver)).rejects.toBeInstanceOf(
            SubscriptionUnavailableError
        );
    });

    it("raises an auth error when Recharge rejects the token", async () => {
        const resolver = makeResolver({
            findOrdersByExternalIds: vi
                .fn()
                .mockResolvedValue({ kind: "unauthorized" }),
        });

        await expect(answerFor(resolver)).rejects.toBeInstanceOf(
            SubscriptionAuthError
        );
    });

    it("raises a rate-limit error with Recharge's retry delay", async () => {
        const resolver = makeResolver({
            findOrdersByExternalIds: vi.fn().mockResolvedValue({
                kind: "rate_limited",
                retryAfterMs: 4000,
            }),
        });

        await expect(answerFor(resolver)).rejects.toSatisfy(
            (err) =>
                err instanceof SubscriptionRateLimitError &&
                err.retryAfterMs === 4000
        );
    });

    it("delegates the token check", async () => {
        const checkToken = vi.fn().mockResolvedValue("valid");

        await expect(
            makeResolver({ checkToken }).verifyToken(TOKEN)
        ).resolves.toBe("valid");
        expect(checkToken).toHaveBeenCalledWith(TOKEN);
    });
});

describe("RechargeSubscriptionResolver: required fields", () => {
    it.each([
        ["no type", { type: null }],
        ["a type it does not know", { type: "gift" }],
        ["no line items", { line_items: null }],
        ["no subtotal", { subtotal_price: null }],
        ["an empty subtotal", { subtotal_price: " " }],
        ["a subtotal that is not a number", { subtotal_price: "n/a" }],
        ["a negative subtotal", { subtotal_price: "-1.00" }],
        ["a line with no type", { line_items: [{ purchase_item_id: 98765 }] }],
        [
            "a line of a type it does not know",
            {
                line_items: [
                    subscriptionLine,
                    { purchase_item_id: 7, purchase_item_type: "bundle" },
                ],
            },
        ],
        [
            "a subscription line that names no subscription",
            { line_items: [{ purchase_item_type: "subscription" }] },
        ],
    ])(
        "retries an order with %s, never resolving it as none or free",
        async (_case, over) => {
            const resolver = makeResolver(found({ ...checkoutOrder, ...over }));

            await expect(answerFor(resolver)).resolves.toEqual({
                outcome: "incomplete",
            });
        }
    );

    it("retries a one-time order with no type rather than calling it a plain purchase", async () => {
        const resolver = makeResolver(
            found({
                ...checkoutOrder,
                type: undefined,
                line_items: [
                    { ...subscriptionLine, purchase_item_type: "onetime" },
                ],
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "incomplete",
        });
    });

    it("reads the line type regardless of case, and a one-time line without an id", async () => {
        const resolver = makeResolver(
            found({
                ...checkoutOrder,
                line_items: [
                    {
                        purchase_item_id: 98765,
                        purchase_item_type: "Subscription",
                    },
                    { purchase_item_type: "OneTime" },
                ],
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "checkout", providerSubscriptionIds: ["98765"] })
        );
    });

    it("counts a fully discounted checkout at 0", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, subtotal_price: "0.00" })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "checkout", merchandiseAmount: 0 })
        );
    });

    it("reads the order type regardless of case", async () => {
        const resolver = makeResolver(
            found({ ...renewalOrder, type: "RECURRING" })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "renewal" })
        );
    });
});

describe("RechargeSubscriptionResolver: prepaid charges", () => {
    const shipment = (
        id: number,
        processedAt: string | null,
        over: Partial<RechargeOrder> = {}
    ): RechargeOrder => ({
        ...prepaidCheckout,
        id,
        type: "recurring",
        subtotal_price: "0.00",
        processed_at: processedAt,
        external_order_id: { ecommerce: `shopify-${id}` },
        ...over,
    });
    const queued = (id: number) =>
        shipment(id, null, { scheduled_at: "2027-03-01T00:00:00Z" });
    const paidAtCheckout: RechargeOrder = {
        ...prepaidCheckout,
        id: 100,
        processed_at: "2026-10-01T10:00:00Z",
    };
    const siblings = (...orders: RechargeOrder[]) => ({
        findOrdersByChargeId: vi
            .fn()
            .mockResolvedValue({ kind: "found", value: orders }),
    });
    const shopifyRef = (id: number, over: Partial<SubscriptionOrderRef> = {}) =>
        ref({ externalId: `shopify-${id}`, ...over });

    it("reads a 0 order of a charge paid at checkout as a prepaid shipment", async () => {
        const current = shipment(101, "2026-11-01T10:00:00Z");
        const client = {
            ...found(current),
            ...siblings(paidAtCheckout, current, queued(102)),
        };

        const answer = await answerFor(makeResolver(client), shopifyRef(101));

        expect(client.findOrdersByChargeId).toHaveBeenCalledWith("555", TOKEN, {
            requests: 0,
        });
        expect(answer).toEqual(
            resolvedAs({
                kind: "prepaid_shipment",
                cyclesCovered: 0,
                merchandiseAmount: 0,
                chargeIds: ["555"],
            })
        );
    });

    it("reads a later order with an add-on to pay as a shipment, though its charging order was never counted here", async () => {
        const current = shipment(101, "2026-11-01T10:00:00Z", {
            subtotal_price: "12.00",
        });
        const resolver = makeResolver({
            ...found(current),
            ...siblings(paidAtCheckout, current),
        });

        await expect(answerFor(resolver, shopifyRef(101))).resolves.toEqual(
            resolvedAs({ kind: "prepaid_shipment", merchandiseAmount: 0 })
        );
    });

    it("counts the cycles of the order a later prepaid charge was paid with", async () => {
        const charged = shipment(200, "2027-01-01T03:00:00Z", {
            subtotal_price: "81.00",
        });
        const resolver = makeResolver({
            ...found(charged),
            ...siblings(
                shipment(201, "2027-02-01T03:00:00Z"),
                charged,
                queued(202),
                queued(203)
            ),
        });

        await expect(answerFor(resolver, shopifyRef(200))).resolves.toEqual(
            resolvedAs({
                kind: "renewal",
                cyclesCovered: 3,
                merchandiseAmount: 81,
                chargeIds: ["555"],
            })
        );
    });

    it("counts a fully discounted charging order as a renewal, not a shipment", async () => {
        const charged = shipment(200, "2027-01-01T03:00:00Z");
        const resolver = makeResolver({
            ...found(charged),
            ...siblings(charged, shipment(201, "2027-02-01T03:00:00Z")),
        });

        await expect(answerFor(resolver, shopifyRef(200))).resolves.toEqual(
            resolvedAs({
                kind: "renewal",
                cyclesCovered: 3,
                merchandiseAmount: 0,
            })
        );
    });

    it("ignores a tie between later orders of the charge", async () => {
        const charged = shipment(200, "2027-01-01T03:00:00Z");
        const resolver = makeResolver({
            ...found(charged),
            ...siblings(
                charged,
                shipment(201, "2027-02-01T03:00:00Z"),
                shipment(202, "2027-02-01T03:00:00Z")
            ),
        });

        await expect(answerFor(resolver, shopifyRef(200))).resolves.toEqual(
            resolvedAs({ kind: "renewal" })
        );
    });

    it("lists a charge once for all of its orders in a batch", async () => {
        const first = shipment(101, "2026-11-01T10:00:00Z");
        const second = shipment(102, "2026-12-01T10:00:00Z");
        const client = {
            ...found(first, second),
            ...siblings(paidAtCheckout, first, second),
        };

        const answers = await makeResolver(client).resolveBatch(
            [shopifyRef(101), shopifyRef(102)],
            TOKEN,
            { requests: 0 }
        );

        expect(client.findOrdersByChargeId).toHaveBeenCalledOnce();
        expect([...answers.values()]).toEqual([
            resolvedAs({ kind: "prepaid_shipment" }),
            resolvedAs({ kind: "prepaid_shipment" }),
        ]);
    });

    it("reads a shipment of a charge already counted without listing the charge", async () => {
        const isChargeCounted = vi.fn().mockResolvedValue(true);
        const current = shipment(101, "2026-11-01T10:00:00Z", {
            subtotal_price: "12.00",
        });
        const client = { ...found(current), ...siblings() };

        const answer = await answerFor(
            makeResolver(client),
            shopifyRef(101, { isChargeCounted })
        );

        expect(isChargeCounted).toHaveBeenCalledWith("555");
        expect(client.findOrdersByChargeId).not.toHaveBeenCalled();
        expect(answer).toEqual(
            resolvedAs({
                kind: "prepaid_shipment",
                cyclesCovered: 0,
                merchandiseAmount: 0,
            })
        );
    });

    it.each([
        ["the order is not among its charge's orders", [paidAtCheckout]],
        [
            "a sibling was neither processed nor scheduled",
            [paidAtCheckout, shipment(102, null)],
        ],
        [
            "two orders were processed first at the same time",
            [
                paidAtCheckout,
                shipment(102, "2026-10-01T10:00:00Z"),
                shipment(101, "2026-11-01T10:00:00Z"),
            ],
        ],
    ])("retries instead of guessing when %s", async (_case, listed) => {
        const resolver = makeResolver({
            ...found(shipment(101, "2026-11-01T10:00:00Z")),
            ...siblings(...listed),
        });

        await expect(answerFor(resolver, shopifyRef(101))).resolves.toEqual({
            outcome: "incomplete",
        });
    });

    it("retries an order with no processed time instead of guessing", async () => {
        const current = shipment(101, null, {
            scheduled_at: "2026-11-01T00:00:00Z",
        });
        const resolver = makeResolver({
            ...found(current),
            ...siblings(paidAtCheckout, current),
        });

        await expect(answerFor(resolver, shopifyRef(101))).resolves.toEqual({
            outcome: "incomplete",
        });
    });

    it("retries a recurring prepaid order without a charge", async () => {
        const resolver = makeResolver(
            found(shipment(101, "2026-11-01T10:00:00Z", { charge: null }))
        );

        await expect(answerFor(resolver, shopifyRef(101))).resolves.toEqual({
            outcome: "incomplete",
        });
    });

    it.each([
        ["truncated", SubscriptionUnavailableError],
        ["unavailable", SubscriptionUnavailableError],
        ["unauthorized", SubscriptionAuthError],
    ])("fails the batch on a %s charge listing", async (kind, error) => {
        const resolver = makeResolver({
            ...found(shipment(101, "2026-11-01T10:00:00Z")),
            findOrdersByChargeId: vi.fn().mockResolvedValue({ kind }),
        });

        await expect(
            answerFor(resolver, shopifyRef(101))
        ).rejects.toBeInstanceOf(error);
    });

    it("does not ask whether a charge was counted for a checkout", async () => {
        const isChargeCounted = vi.fn();

        await answerFor(
            makeResolver(found(prepaidCheckout)),
            ref({ isChargeCounted })
        );

        expect(isChargeCounted).not.toHaveBeenCalled();
    });
});

describe("RechargeSubscriptionResolver: currency", () => {
    it("holds an amount in another currency than the order's, with both currencies", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: "usd" })
        );

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "currency_mismatch",
            providerCurrency: "usd",
            orderCurrency: "EUR",
        });
    });

    it("holds an order that names no currency", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: null })
        );

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "currency_mismatch",
            providerCurrency: null,
            orderCurrency: "EUR",
        });
    });

    it("compares currencies regardless of case", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: "EUR" })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ merchandiseAmount: 27 })
        );
    });

    it("holds a Shopify order when one of its subscription orders is in another currency", async () => {
        const resolver = makeResolver(
            found(checkoutOrder, { ...renewalOrder, id: 2, currency: "gbp" })
        );

        await expect(answerFor(resolver)).resolves.toMatchObject({
            outcome: "currency_mismatch",
            providerCurrency: "gbp",
        });
    });

    it("does not hold a plain order over its currency", async () => {
        const resolver = makeResolver(
            found({
                ...checkoutOrder,
                currency: null,
                line_items: [
                    { ...subscriptionLine, purchase_item_type: "onetime" },
                ],
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "none" })
        );
    });
});

describe("RechargeSubscriptionResolver: a Shopify order split in several", () => {
    const second: RechargeOrder = {
        ...checkoutOrder,
        id: 1234568,
        subtotal_price: "13.50",
        charge: { id: 556 },
        line_items: [
            { purchase_item_id: 11111, purchase_item_type: "subscription" },
        ],
    };

    it("merges subscription ids and charges, and sums the amounts", async () => {
        const resolver = makeResolver(found(second, checkoutOrder));

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "resolved",
            order: {
                kind: "checkout",
                providerSubscriptionIds: ["98765", "11111"],
                chargeIds: ["555", "556"],
                cyclesCovered: 1,
                merchandiseAmount: 40.5,
            },
        });
    });

    it("takes the strongest kind", async () => {
        const resolver = makeResolver(
            found({ ...renewalOrder, id: 1 }, { ...second, id: 2 })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ kind: "checkout" })
        );
    });

    it("ignores the orders without a subscription line", async () => {
        const oneTime: RechargeOrder = {
            ...checkoutOrder,
            id: 2,
            subtotal_price: "9.00",
            line_items: [
                { purchase_item_id: 5, purchase_item_type: "onetime" },
            ],
        };
        const resolver = makeResolver(found(checkoutOrder, oneTime));

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({
                kind: "checkout",
                providerSubscriptionIds: ["98765"],
                merchandiseAmount: 27,
            })
        );
    });

    it("keeps the longest prepaid span", async () => {
        const resolver = makeResolver(
            found(prepaidCheckout, {
                ...second,
                is_prepaid: true,
                include: {
                    subscriptions: [
                        {
                            id: 11111,
                            order_interval_frequency: 1,
                            charge_interval_frequency: 6,
                        },
                    ],
                },
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({ cyclesCovered: 6 })
        );
    });

    it("keeps the longest span among the subscriptions of one prepaid order", async () => {
        const resolver = makeResolver(
            found({
                ...prepaidCheckout,
                line_items: [
                    subscriptionLine,
                    {
                        purchase_item_id: 22222,
                        purchase_item_type: "subscription",
                    },
                    {
                        purchase_item_id: 33333,
                        purchase_item_type: "subscription",
                    },
                ],
                include: {
                    subscriptions: [
                        threeMonthPrepaid,
                        {
                            id: 22222,
                            order_interval_frequency: 2,
                            charge_interval_frequency: 12,
                        },
                        {
                            id: 33333,
                            order_interval_frequency: 1,
                            charge_interval_frequency: 1,
                        },
                    ],
                },
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual(
            resolvedAs({
                cyclesCovered: 6,
                providerSubscriptionIds: ["98765", "22222", "33333"],
            })
        );
    });

    it("retries a prepaid order when any of its subscriptions has no interval", async () => {
        const resolver = makeResolver(
            found({
                ...prepaidCheckout,
                line_items: [
                    subscriptionLine,
                    {
                        purchase_item_id: 22222,
                        purchase_item_type: "subscription",
                    },
                ],
            })
        );

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "incomplete",
        });
    });

    it("retries the whole Shopify order when one of its Recharge orders is incomplete", async () => {
        const resolver = makeResolver(
            found(checkoutOrder, { ...prepaidCheckout, id: 2, include: null })
        );

        await expect(answerFor(resolver)).resolves.toEqual({
            outcome: "incomplete",
        });
    });
});
