import type {
    RechargeClient,
    RechargeOrder,
} from "@backend-infrastructure/integrations/recharge";
import { describe, expect, it, vi } from "vitest";
import { RechargeSubscriptionResolver } from "./RechargeSubscriptionResolver";
import {
    SubscriptionAuthError,
    type SubscriptionOrderRef,
    SubscriptionRateLimitError,
    SubscriptionUnavailableError,
} from "./types";

vi.mock("@backend-infrastructure/external/logger", () => ({
    log: { warn: vi.fn() },
}));

const TOKEN = "recharge-token";

const subscriptionLine = {
    purchase_item_id: 98765,
    purchase_item_type: "subscription",
};

const checkoutOrder: RechargeOrder = {
    id: 1234567,
    type: "checkout",
    is_prepaid: false,
    subtotal_price: "27.00",
    currency: "eur",
    charge: { id: 555 },
    line_items: [subscriptionLine],
};

const renewalOrder: RechargeOrder = { ...checkoutOrder, type: "recurring" };

const prepaidCheckout: RechargeOrder = {
    ...checkoutOrder,
    is_prepaid: true,
    subtotal_price: "81.00",
};

const prepaidShipment: RechargeOrder = {
    ...renewalOrder,
    is_prepaid: true,
    subtotal_price: "0.00",
};

const threeMonthPrepaid = {
    id: 98765,
    order_interval_frequency: 1,
    charge_interval_frequency: 3,
};

function makeResolver(client: Partial<Record<keyof RechargeClient, unknown>>) {
    const resolver = new RechargeSubscriptionResolver({
        checkToken: vi.fn(),
        findOrdersByExternalId: vi.fn(),
        getSubscription: vi.fn(),
        ...client,
    } as unknown as RechargeClient);
    return resolver;
}

const found = (...orders: RechargeOrder[]) => ({
    findOrdersByExternalId: vi.fn().mockResolvedValue({
        kind: "found",
        value: orders,
    }),
});

const ref = (
    over: Partial<SubscriptionOrderRef> = {}
): SubscriptionOrderRef => ({
    externalId: "5551234",
    currencyCode: "EUR",
    isChargeCounted: vi.fn().mockResolvedValue(false),
    ...over,
});

describe("RechargeSubscriptionResolver", () => {
    it("reads a monthly checkout as one cycle on the discounted subtotal", async () => {
        const resolver = makeResolver(found(checkoutOrder));

        await expect(resolver.resolve(ref(), TOKEN)).resolves.toEqual({
            kind: "checkout",
            providerSubscriptionIds: ["98765"],
            chargeIds: ["555"],
            cyclesCovered: 1,
            merchandiseAmount: 27,
        });
    });

    it("asks Recharge for the Shopify order id", async () => {
        const client = found(checkoutOrder);
        await makeResolver(client).resolve(ref(), TOKEN);

        expect(client.findOrdersByExternalId).toHaveBeenCalledWith(
            "5551234",
            TOKEN
        );
    });

    it("reads a recurring order as a renewal", async () => {
        const resolver = makeResolver(found(renewalOrder));

        const result = await resolver.resolve(ref({ externalId: "1" }), TOKEN);

        expect(result).toMatchObject({ kind: "renewal", cyclesCovered: 1 });
    });

    it("keeps a fully discounted renewal at 0 so it is not counted", async () => {
        const resolver = makeResolver(
            found({ ...renewalOrder, subtotal_price: "0.00" })
        );

        const result = await resolver.resolve(ref({ externalId: "1" }), TOKEN);

        expect(result).toMatchObject({
            kind: "renewal",
            merchandiseAmount: 0,
        });
    });

    it("counts one cycle per interval a prepaid charge pays for", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout),
            getSubscription: vi.fn().mockResolvedValue({
                kind: "found",
                value: threeMonthPrepaid,
            }),
        });

        const result = await resolver.resolve(ref({ externalId: "1" }), TOKEN);

        expect(result).toMatchObject({
            kind: "checkout",
            cyclesCovered: 3,
            merchandiseAmount: 81,
        });
    });

    it("recognises the 0 prepaid shipments that follow a prepaid charge", async () => {
        const resolver = makeResolver(found(prepaidShipment));

        const result = await resolver.resolve(ref({ externalId: "1" }), TOKEN);

        expect(result).toMatchObject({
            kind: "prepaid_shipment",
            cyclesCovered: 0,
        });
    });

    it("raises an unavailable error while a prepaid order's subscription cannot be read", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout),
            getSubscription: vi.fn().mockResolvedValue({ kind: "unavailable" }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).rejects.toBeInstanceOf(SubscriptionUnavailableError);
    });

    it("answers none for an order without a subscription line", async () => {
        const resolver = makeResolver(
            found({
                ...checkoutOrder,
                line_items: [
                    { ...subscriptionLine, purchase_item_type: "onetime" },
                ],
            })
        );

        const result = await resolver.resolve(ref({ externalId: "1" }), TOKEN);

        expect(result).toMatchObject({ kind: "none" });
    });

    it("retries when the order is missing", async () => {
        const resolver = makeResolver({
            findOrdersByExternalId: vi
                .fn()
                .mockResolvedValue({ kind: "missing" }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).resolves.toBe("retry");
    });

    it("raises an unavailable error when the provider cannot be reached", async () => {
        const resolver = makeResolver({
            findOrdersByExternalId: vi
                .fn()
                .mockResolvedValue({ kind: "unavailable" }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).rejects.toBeInstanceOf(SubscriptionUnavailableError);
    });

    it("raises an auth error when Recharge rejects the token", async () => {
        const resolver = makeResolver({
            findOrdersByExternalId: vi
                .fn()
                .mockResolvedValue({ kind: "unauthorized" }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).rejects.toBeInstanceOf(SubscriptionAuthError);
    });

    it("raises a rate-limit error with Recharge's retry delay", async () => {
        const resolver = makeResolver({
            findOrdersByExternalId: vi.fn().mockResolvedValue({
                kind: "rate_limited",
                retryAfterMs: 4000,
            }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).rejects.toMatchObject({
            name: "SubscriptionRateLimitError",
            retryAfterMs: 4000,
        });
    });

    it("raises a rate-limit error when the prepaid lookup is throttled", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout),
            getSubscription: vi.fn().mockResolvedValue({
                kind: "rate_limited",
                retryAfterMs: 2000,
            }),
        });

        await expect(
            resolver.resolve(ref({ externalId: "1" }), TOKEN)
        ).rejects.toBeInstanceOf(SubscriptionRateLimitError);
    });

    it("delegates the token check", async () => {
        const checkToken = vi.fn().mockResolvedValue("valid");

        await expect(
            makeResolver({ checkToken }).verifyToken(TOKEN)
        ).resolves.toBe("valid");
        expect(checkToken).toHaveBeenCalledWith(TOKEN);
    });
});

describe("RechargeSubscriptionResolver: prepaid charges", () => {
    const paidShipment: RechargeOrder = {
        ...prepaidCheckout,
        type: "recurring",
        subtotal_price: "12.00",
    };

    it("reads a prepaid shipment of a charge already counted, even with an add-on to pay", async () => {
        const isChargeCounted = vi.fn().mockResolvedValue(true);
        const resolver = makeResolver(found(paidShipment));

        const result = await resolver.resolve(ref({ isChargeCounted }), TOKEN);

        expect(isChargeCounted).toHaveBeenCalledWith("555");
        expect(result).toMatchObject({
            kind: "prepaid_shipment",
            cyclesCovered: 0,
            merchandiseAmount: 0,
        });
    });

    it("counts the first order of a prepaid charge nobody counted yet", async () => {
        const resolver = makeResolver({
            ...found(paidShipment),
            getSubscription: vi.fn().mockResolvedValue({
                kind: "found",
                value: threeMonthPrepaid,
            }),
        });

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({
            kind: "renewal",
            cyclesCovered: 3,
            merchandiseAmount: 12,
            chargeIds: ["555"],
        });
    });

    it("does not ask whether a charge was counted for a checkout", async () => {
        const isChargeCounted = vi.fn();

        await makeResolver(found(checkoutOrder)).resolve(
            ref({ isChargeCounted }),
            TOKEN
        );

        expect(isChargeCounted).not.toHaveBeenCalled();
    });

    it("counts one cycle when the token cannot read subscriptions, without failing the connection", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout),
            getSubscription: vi
                .fn()
                .mockResolvedValue({ kind: "unauthorized" }),
        });

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({ kind: "checkout", cyclesCovered: 1 });
    });
});

describe("RechargeSubscriptionResolver: currency", () => {
    it("earns nothing on an amount in another currency than the order's", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: "usd" })
        );

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({
            kind: "checkout",
            merchandiseAmount: 0,
        });
    });

    it("compares currencies regardless of case", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: "EUR" })
        );

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({ merchandiseAmount: 27 });
    });

    it("trusts an order that names no currency", async () => {
        const resolver = makeResolver(
            found({ ...checkoutOrder, currency: null })
        );

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({ merchandiseAmount: 27 });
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

        await expect(resolver.resolve(ref(), TOKEN)).resolves.toEqual({
            kind: "checkout",
            providerSubscriptionIds: ["98765", "11111"],
            chargeIds: ["555", "556"],
            cyclesCovered: 1,
            merchandiseAmount: 40.5,
        });
    });

    it("takes the strongest kind", async () => {
        const resolver = makeResolver(
            found({ ...renewalOrder, id: 1 }, { ...second, id: 2 })
        );

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({ kind: "checkout" });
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

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({
            kind: "checkout",
            providerSubscriptionIds: ["98765"],
            merchandiseAmount: 27,
        });
    });

    it("keeps the longest prepaid span", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout, { ...second, is_prepaid: true }),
            getSubscription: vi
                .fn()
                .mockResolvedValueOnce({
                    kind: "found",
                    value: threeMonthPrepaid,
                })
                .mockResolvedValueOnce({
                    kind: "found",
                    value: {
                        ...threeMonthPrepaid,
                        charge_interval_frequency: 6,
                    },
                }),
        });

        const result = await resolver.resolve(ref(), TOKEN);

        expect(result).toMatchObject({ cyclesCovered: 6 });
    });

    it("counts one cycle when a prepaid order's subscription is not found", async () => {
        const resolver = makeResolver({
            ...found(prepaidCheckout),
            getSubscription: vi.fn().mockResolvedValue({ kind: "missing" }),
        });

        await expect(resolver.resolve(ref(), TOKEN)).resolves.toMatchObject({
            cyclesCovered: 1,
        });
    });
});
