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
    it("treats only a contract source as a renewal", () => {
        expect(hasRenewalSignal({ source_name: "subscription_contract" })).toBe(
            true
        );
        expect(hasRenewalSignal({ source_name: "web" })).toBe(false);
        expect(hasRenewalSignal({})).toBe(false);
    });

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
});

describe("pendingSubscription", () => {
    const pending = {
        state: "pending",
        attempts: 0,
        nextAttemptAt: null,
    };
    const planOnly = { ...pending, candidate: "selling_plan" };
    const possibleRenewal = { ...pending, candidate: "possible_renewal" };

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
