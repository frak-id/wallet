import { describe, expect, it, vi } from "vitest";
import { hasRenewalSignal, pendingSubscription } from "./subscriptionSignals";

vi.mock("@backend-infrastructure", () => ({
    log: { error: vi.fn(), warn: vi.fn() },
}));

const line = (over: Record<string, unknown> = {}) =>
    ({
        product_id: 1,
        quantity: 1,
        price: "10.00",
        name: "Coffee",
        title: "Coffee",
        ...over,
    }) as never;

const order = (over: Record<string, unknown> = {}) =>
    ({
        line_items: [line()],
        note_attributes: [],
        source_name: "web",
        ...over,
    }) as never;

describe("hasRenewalSignal", () => {
    it.each([
        "subscription_contract",
        "subscription_contract_checkout_one",
        "subscription_contract_billing_attempt",
    ])("treats the contract source %s as a renewal", (source_name) => {
        expect(hasRenewalSignal({ source_name })).toBe(true);
    });

    it.each([
        "subscription_contractual",
        "subscription_contract-checkout",
        "subscription",
        "web",
        "",
        null,
        undefined,
    ])("does not treat the source %s as a renewal", (source_name) => {
        expect(hasRenewalSignal({ source_name })).toBe(false);
    });

    it.each([
        42,
        true,
        ["subscription_contract"],
        { name: "subscription_contract" },
    ])(
        "reads a source of another type (%j) as no renewal, without failing",
        (source_name) => {
            expect(hasRenewalSignal({ source_name } as never)).toBe(false);
        }
    );

    it("needs no connected provider: a merchant that never connected is guarded too", () => {
        expect(
            hasRenewalSignal(order({ source_name: "subscription_contract" }))
        ).toBe(true);
    });

    it("reads a provider note as a hint, not a renewal", () => {
        const withNote = order({
            note_attributes: [{ name: "rc_subscription_ids", value: "1" }],
        });

        expect(hasRenewalSignal(withNote)).toBe(false);
    });

    it("reads a recurring-order tag as a hint, not a renewal", () => {
        expect(
            hasRenewalSignal(order({ tags: "Subscription Recurring Order" }))
        ).toBe(false);
    });
});

describe("pendingSubscription", () => {
    const pending = {
        state: "pending",
        attempts: 0,
        nextAttemptAt: null,
    };
    const planOnly = expect.objectContaining({
        subscription: { ...pending, candidate: "selling_plan" },
    });
    const possibleRenewal = expect.objectContaining({
        subscription: { ...pending, candidate: "possible_renewal" },
    });

    it.each([
        [
            "renewal_source",
            { source_name: "subscription_contract" },
            true,
            false,
        ],
        [
            "recurring_order_tag",
            { tags: "Subscription Recurring Order" },
            false,
            false,
        ],
        [
            "provider_note",
            { note_attributes: [{ name: "rc_charge_id", value: "1" }] },
            false,
            false,
        ],
        ["known_subscriber", {}, false, true],
        [
            "selling_plan",
            { line_items: [line({ selling_plan_id: 1 })] },
            false,
            false,
        ],
        ["subscription_tag", { tags: "Prepaid" }, false, false],
    ])(
        "names the %s signal that marked the order",
        async (signal, over, renewalSignal, known) => {
            await expect(
                pendingSubscription({
                    provider: "recharge",
                    order: order(over),
                    renewalSignal,
                    hasKnownSubscriber: vi.fn().mockResolvedValue(known),
                })
            ).resolves.toMatchObject({ signal });
        }
    );

    it("leaves a merchant without a provider alone", async () => {
        const known = vi.fn();

        await expect(
            pendingSubscription({
                provider: null,
                order: order({ line_items: [line({ selling_plan_id: 1 })] }),
                renewalSignal: false,
                hasKnownSubscriber: known,
            })
        ).resolves.toBeUndefined();
        expect(known).not.toHaveBeenCalled();
    });

    it("marks an order sold through a selling plan", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({ line_items: [line({ selling_plan_id: 1 })] }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(planOnly);
    });

    it.each([
        ["a renewal source", { source_name: "subscription_contract" }, true],
        [
            "a recurring-order tag",
            { tags: "Subscription Recurring Order" },
            false,
        ],
        [
            "a provider note",
            { note_attributes: [{ name: "rc_charge_id", value: "1" }] },
            false,
        ],
        ["a subscription tag", { tags: "Subscription" }, false],
    ])(
        "leaves a merchant without a provider alone on %s",
        async (_, over, renewalSignal) => {
            await expect(
                pendingSubscription({
                    provider: null,
                    order: order(over),
                    renewalSignal,
                    hasKnownSubscriber: vi.fn().mockResolvedValue(true),
                })
            ).resolves.toBeUndefined();
        }
    );

    it("marks a line with a null selling plan id but an allocation", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({
                    line_items: [
                        line({
                            selling_plan_id: null,
                            selling_plan_allocation: { selling_plan: {} },
                        }),
                    ],
                }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(planOnly);
    });

    it.each([
        "Subscription",
        "Subscription First Order",
        "Prepaid",
        " prepaid ",
        "VIP, subscription first order",
    ])("marks an order tagged %j as a selling plan order", async (tags) => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({ tags }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(planOnly);
    });

    it.each([
        "Subscription Recurring Order",
        "subscription recurring order",
        "VIP,  Subscription Recurring Order ",
    ])("marks an order tagged %j as a possible renewal", async (tags) => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({ tags }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(possibleRenewal);
    });

    it.each([
        "Subscriptions",
        "Subscription Recurring",
        "Prepaid shipping",
        "",
        null,
    ])(
        "ignores the tags %j, which are not whole subscription tags",
        async (tags) => {
            await expect(
                pendingSubscription({
                    provider: "recharge",
                    order: order({ tags }),
                    renewalSignal: false,
                    hasKnownSubscriber: vi.fn().mockResolvedValue(false),
                })
            ).resolves.toBeUndefined();
        }
    );

    it.each([
        [
            "a recurring-order tag",
            { tags: "Subscription, Subscription Recurring Order" },
        ],
        [
            "a provider note",
            {
                tags: "Prepaid",
                line_items: [line({ selling_plan_id: 1 })],
                note_attributes: [{ name: "rc_charge_id", value: "1" }],
            },
        ],
    ])("lets %s outrank the weak signals it comes with", async (_, over) => {
        const marked = await pendingSubscription({
            provider: "recharge",
            order: order(over),
            renewalSignal: false,
            hasKnownSubscriber: vi.fn().mockResolvedValue(false),
        });

        expect(marked).toEqual(possibleRenewal);
        expect(marked?.signal).not.toMatch(/selling_plan|subscription_tag/);
    });

    it("marks an order carrying a selling plan allocation", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({
                    line_items: [line({ selling_plan_allocation: {} })],
                }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(planOnly);
    });

    it("marks an order carrying a provider note", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({
                    note_attributes: [
                        { name: "rc_subscription_ids", value: "1" },
                    ],
                }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(possibleRenewal);
    });

    it("marks an order from a known subscriber", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order(),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(true),
            })
        ).resolves.toEqual(possibleRenewal);
    });

    it("marks an order with a renewal signal as a possible renewal", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({ source_name: "subscription_contract" }),
                renewalSignal: true,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toEqual(possibleRenewal);
    });

    it("never treats a known subscriber's selling plan order as a plain subscription checkout", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order({ line_items: [line({ selling_plan_id: 1 })] }),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(true),
            })
        ).resolves.toEqual(possibleRenewal);
    });

    it.each([
        ["tags sent as a list", { tags: ["Subscription Recurring Order"] }],
        ["tags sent as a number", { tags: 12 }],
        [
            "a note attribute named by a number",
            { note_attributes: [{ name: 12, value: "x" }] },
        ],
        ["an empty note attribute", { note_attributes: [null] }],
        ["note attributes sent as text", { note_attributes: "rc_charge_id" }],
        [
            "note attributes sent as an object",
            { note_attributes: { name: "rc_charge_id", value: "1" } },
        ],
    ])("reads %s as no signal, without failing", async (_case, over) => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order(over),
                renewalSignal: false,
                hasKnownSubscriber: async () => false,
            })
        ).resolves.toBeUndefined();
    });

    it("leaves any other order untouched", async () => {
        await expect(
            pendingSubscription({
                provider: "recharge",
                order: order(),
                renewalSignal: false,
                hasKnownSubscriber: vi.fn().mockResolvedValue(false),
            })
        ).resolves.toBeUndefined();
    });
});
