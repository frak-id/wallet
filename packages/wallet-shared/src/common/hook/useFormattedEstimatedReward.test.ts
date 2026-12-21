import { describe, expect, test } from "../../../tests/vitest-fixtures";
import { selectFormattedReward } from "./useFormattedEstimatedReward";

describe("selectFormattedReward product context", () => {
    const fixed = (amount: number) => ({
        payoutType: "fixed" as const,
        amount: {
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        },
    });

    // A richer campaign scoped to a product we're not showing, and a poorer
    // one scoped to the product we are.
    const rewards = [
        {
            campaignId: "rich-elsewhere",
            name: "Rich, other product",
            conditions: [],
            interactionTypeKey: "purchase",
            referrer: fixed(50),
            productScope: [{ field: "sku", operator: "eq", value: "HAT-1" }],
        },
        {
            campaignId: "poor-here",
            name: "Poorer, this product",
            conditions: [],
            interactionTypeKey: "purchase",
            referrer: fixed(5),
            productScope: [{ field: "sku", operator: "eq", value: "SHOE-42" }],
        },
    ] as never;

    test("advertises the campaign that applies to the shown product", () => {
        const selected = selectFormattedReward({
            products: [{ sku: "SHOE-42" }],
        })(rewards);

        expect(selected?.formatted).toMatch(/^5\s€$/);
        expect(selected?.matchedProducts).toEqual([{ sku: "SHOE-42" }]);
    });

    test("keeps the unscoped ranking when no product context is given", () => {
        expect(selectFormattedReward({})(rewards)?.formatted).toMatch(
            /^50\s€$/
        );
    });
});

describe("selectFormattedReward subscription plan", () => {
    const fixed = (amount: number) => ({
        payoutType: "fixed" as const,
        amount: {
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        },
    });
    const subscription = {
        stepBy: "cycle" as const,
        steps: [
            { from: 1, to: 1, referrer: fixed(10) },
            { from: 2, to: 5, referrer: fixed(5) },
        ],
    };
    const plan = {
        campaignId: "plan",
        name: "Plan",
        conditions: [],
        interactionTypeKey: "purchase",
        referrer: fixed(10),
        subscription,
    };
    const oneShot = {
        campaignId: "one-shot",
        name: "One shot",
        conditions: [],
        interactionTypeKey: "purchase",
        referrer: fixed(5),
    };

    test("carries the plan of the winning campaign as a ceiling", () => {
        const selected = selectFormattedReward({})([oneShot, plan] as never);

        expect(selected?.formatted).toMatch(/^30\s€$/);
        expect(selected?.upTo).toBe(true);
        expect(selected?.subscription).toEqual(subscription);
    });

    test("carries a mixed plan as a floor, never a ceiling", () => {
        const mixed = {
            ...plan,
            subscription: {
                stepBy: "cycle" as const,
                steps: [
                    { from: 1, to: 1, referrer: fixed(10) },
                    {
                        from: 2,
                        to: 5,
                        referrer: {
                            payoutType: "percentage" as const,
                            percent: 20,
                            percentOf: "purchase_amount" as const,
                        },
                    },
                ],
            },
        };
        const selected = selectFormattedReward({})([mixed] as never);

        expect(selected?.formatted).toMatch(/^10\s€$/);
        expect(selected?.from).toBe(true);
        expect(selected?.upTo).toBeUndefined();
        expect(selected?.subscription).toEqual(mixed.subscription);
    });

    test("carries no plan when a one-shot campaign wins", () => {
        const selected = selectFormattedReward({})([
            { ...oneShot, referrer: fixed(50) },
            plan,
        ] as never);

        expect(selected?.upTo).toBeUndefined();
        expect(selected?.subscription).toBeUndefined();
    });
});

describe("selectFormattedReward reward kind", () => {
    const fixed = (amount: number) => ({
        payoutType: "fixed" as const,
        amount: {
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        },
    });

    const rewards = [
        {
            campaignId: "one-time",
            name: "One time",
            conditions: [],
            interactionTypeKey: "purchase",
            referrer: fixed(40),
        },
        {
            campaignId: "plan",
            name: "Plan",
            conditions: [],
            interactionTypeKey: "purchase",
            referrer: fixed(5),
            subscription: {
                steps: [
                    { from: 1, to: 1, referrer: fixed(5) },
                    { from: 2, to: 3, referrer: fixed(5) },
                ],
            },
        },
    ] as never;

    test("keeps a one-time product off the plan", () => {
        const selected = selectFormattedReward({ rewardKind: "purchase" })(
            rewards
        );

        expect(selected?.formatted).toMatch(/^40\s€$/);
        expect(selected?.subscription).toBeUndefined();
    });

    test("advertises the plan on a subscription product", () => {
        const selected = selectFormattedReward({ rewardKind: "subscription" })(
            rewards
        );

        expect(selected?.formatted).toMatch(/^15\s€$/);
        expect(selected?.upTo).toBe(true);
    });

    test("keeps the best of every campaign without a kind", () => {
        expect(selectFormattedReward({})(rewards)?.formatted).toMatch(
            /^40\s€$/
        );
    });
});
