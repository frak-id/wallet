import { describe, expect, it } from "vitest";
import type {
    EstimatedReward,
    MerchantReward,
    SubscriptionRewards,
} from "../types";
import { isPlanReward, selectBestReward } from "./select";
import {
    formatSubscriptionReward,
    getLeadingReward,
    getSubscriptionRank,
} from "./subscription";

const fixed = (eur: number): EstimatedReward => ({
    payoutType: "fixed",
    amount: { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur },
});

const percentage = (percent: number): EstimatedReward => ({
    payoutType: "percentage",
    percent,
    percentOf: "purchase_amount",
});

const subscription = (
    first: EstimatedReward | undefined,
    renewal: EstimatedReward | undefined,
    renewals = 4
): SubscriptionRewards => ({
    steps: [
        ...(first ? [{ from: 1, to: 1, referrer: first }] : []),
        ...(renewal && renewals > 0
            ? [{ from: 2, to: 1 + renewals, referrer: renewal }]
            : []),
    ],
});

const campaign = (
    id: string,
    plan: SubscriptionRewards | undefined,
    referrer?: EstimatedReward
): MerchantReward => ({
    campaignId: id,
    name: id,
    interactionTypeKey: "purchase",
    conditions: [],
    referrer:
        plan?.steps.find((range) => range.from === 1)?.referrer ?? referrer,
    subscription: plan,
});

describe("formatSubscriptionReward", () => {
    it("adds up a fixed plan: first payment plus every renewal", () => {
        const result = formatSubscriptionReward(
            subscription(fixed(10), fixed(5)),
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^30\u00a0€$/);
        expect(result?.parts).toMatchObject({ integer: "30", unit: "€" });
    });

    it("reads a share of each payment as a percentage per payment", () => {
        const result = formatSubscriptionReward(
            subscription(percentage(20), percentage(10)),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ formatted: "20 %", upTo: true });
        expect(result?.parts).toMatchObject({ integer: "20", unit: "%" });
    });

    it("floors a fixed range mixed with an uncapped percentage at its money", () => {
        const result = formatSubscriptionReward(
            subscription(fixed(10), percentage(20)),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ from: true });
        expect(result?.upTo).toBeUndefined();
        expect(result?.formatted).toMatch(/^10\u00a0€$/);
        expect(result?.parts).toMatchObject({ integer: "10", unit: "€" });
    });

    it("floors a percentage-led plan that renews in money at the renewals", () => {
        const result = formatSubscriptionReward(
            subscription(percentage(10), fixed(3)),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ from: true });
        expect(result?.formatted).toMatch(/^12\u00a0€$/);
    });

    it("floors a plan whose tier pays a share of the payment", () => {
        const tiered: EstimatedReward = {
            payoutType: "tiered",
            tierField: "purchase.amount",
            tiers: [
                {
                    minValue: 0,
                    amount: {
                        amount: 4,
                        eurAmount: 4,
                        usdAmount: 4,
                        gbpAmount: 4,
                    },
                },
                { minValue: 50, percent: 5 },
            ],
        };

        const result = formatSubscriptionReward(
            subscription(fixed(10), tiered),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ from: true });
        expect(result?.formatted).toMatch(/^26\u00a0€$/);
    });

    it("keeps a ceiling for a capped plan", () => {
        const result = formatSubscriptionReward(
            subscription(fixed(10), fixed(5)),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ upTo: true });
        expect(result?.from).toBeUndefined();
    });

    it("counts a capped percentage at its cap in the money total", () => {
        const capped: EstimatedReward = {
            payoutType: "percentage",
            percent: 5,
            percentOf: "purchase_amount",
            maxAmount: {
                amount: 3,
                eurAmount: 3,
                usdAmount: 3,
                gbpAmount: 3,
            },
        };
        const result = formatSubscriptionReward(
            subscription(fixed(10), capped, 2),
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^16\u00a0€$/);
    });

    it("has nothing to show for an uncapped percentage plan that is not per cycle", () => {
        expect(
            formatSubscriptionReward(
                {
                    ...subscription(percentage(10), percentage(5)),
                    stepBy: "amount",
                },
                "referrer",
                "eur"
            )
        ).toBeUndefined();
    });

    it("keeps the percentage form for a cycle-based plan", () => {
        const result = formatSubscriptionReward(
            { ...subscription(percentage(10), percentage(5)), stepBy: "cycle" },
            "referrer",
            "eur"
        );

        expect(result?.formatted).toBe("10 %");
    });

    it("totals the money of an amount-based plan", () => {
        const result = formatSubscriptionReward(
            { ...subscription(fixed(10), fixed(5)), stepBy: "amount" },
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^30\u00a0€$/);
    });

    it("rounds the total once instead of each step", () => {
        const result = formatSubscriptionReward(
            { steps: [{ from: 1, to: 12, referrer: fixed(2.5) }] },
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^30\u00a0€$/);
    });

    it.each([
        ["5,40", ",40", "5", subscription(fixed(1.8), fixed(1.2), 3)],
        ["10,60", ",60", "10", subscription(fixed(2.6), fixed(2))],
        ["0,40", ",40", "0", subscription(fixed(0.1), fixed(0.1), 3)],
    ])(
        "keeps the cents of a %s € plan total",
        (amount, decimals, integer, plan) => {
            const result = formatSubscriptionReward(plan, "referrer", "eur");

            expect(result?.formatted).toMatch(new RegExp(`^${amount}\u00a0€$`));
            expect(result?.parts).toMatchObject({
                integer,
                decimals,
                unit: "€",
                whole: false,
            });
            expect(result?.upTo).toBe(true);
        }
    );

    it("keeps the cents of a plan floor", () => {
        const result = formatSubscriptionReward(
            subscription(fixed(10.6), percentage(20)),
            "referrer",
            "eur"
        );

        expect(result).toMatchObject({ from: true });
        expect(result?.formatted).toMatch(/^10,60\u00a0€$/);
    });

    it("has nothing to show for a plan total under half a cent", () => {
        expect(
            formatSubscriptionReward(
                subscription(fixed(0.001), fixed(0.0005), 2),
                "referrer",
                "eur"
            )
        ).toBeUndefined();
    });

    it("multiplies each range's reward by its number of steps", () => {
        const result = formatSubscriptionReward(
            {
                steps: [
                    { from: 1, to: 1, referrer: fixed(10) },
                    { from: 2, to: 3, referrer: fixed(5) },
                    { from: 4, to: 12, referrer: fixed(2) },
                ],
            },
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^38\u00a0€$/);
    });

    it("counts only the first payment when there are no renewals", () => {
        const result = formatSubscriptionReward(
            subscription(fixed(10), fixed(5), 0),
            "referrer",
            "eur"
        );

        expect(result?.formatted).toMatch(/^10\u00a0€$/);
    });

    it("has nothing to show for an audience without a reward", () => {
        expect(
            formatSubscriptionReward(
                subscription(fixed(10), fixed(5)),
                "referee",
                "eur"
            )
        ).toBeUndefined();
    });
});

describe("subscription ranking", () => {
    it("ranks a plan by its whole value", () => {
        expect(
            getSubscriptionRank(
                subscription(fixed(10), fixed(5)),
                "referrer",
                "eurAmount"
            )
        ).toBe(30);
    });

    it("leads with the first payment, else the first renewal", () => {
        expect(
            getLeadingReward(subscription(fixed(10), fixed(5)), "referrer")
        ).toEqual(fixed(10));
        expect(
            getLeadingReward(subscription(undefined, fixed(5)), "referrer")
        ).toEqual(fixed(5));
    });
});

describe("selectBestReward on a subscription campaign", () => {
    it("formats the plan and keeps the first payment's payout type", () => {
        const best = selectBestReward(
            [campaign("sub", subscription(fixed(10), fixed(5)))],
            { currency: "eur" }
        );

        expect(best?.formatted).toMatch(/^30\u00a0€$/);
        expect(best?.upTo).toBe(true);
        expect(best?.payoutType).toBe("fixed");
    });

    it("exposes the plan on the best reward", () => {
        const plan = subscription(fixed(10), fixed(5));
        const best = selectBestReward([campaign("sub", plan)], {
            currency: "eur",
        });

        expect(best?.subscription).toEqual(plan);
    });

    it("reports a mixed plan's money floor as `from`, never as a ceiling", () => {
        const plan = subscription(fixed(10), percentage(20));
        const best = selectBestReward([campaign("sub", plan)], {
            currency: "eur",
        });

        expect(best?.formatted).toMatch(/^10\u00a0€$/);
        expect(best?.from).toBe(true);
        expect(best?.upTo).toBeUndefined();
        expect(best?.subscription).toEqual(plan);
        expect(isPlanReward(best)).toBe(true);
    });

    it("keeps the plan, with no figure prefix, when the plan has no money", () => {
        const plan = {
            ...subscription(percentage(10), percentage(5)),
            stepBy: "amount" as const,
        };
        const best = selectBestReward([campaign("sub", plan)], {
            currency: "eur",
        });

        expect(best?.formatted).toBe("10 %");
        expect(best?.upTo).toBeUndefined();
        expect(best?.from).toBeUndefined();
        expect(isPlanReward(best)).toBe(true);
    });

    it("shows no figure for a plan whose money rounds to zero", () => {
        const best = selectBestReward(
            [campaign("sub", subscription(fixed(0.004), undefined))],
            { currency: "eur" }
        );

        expect(best).toBeUndefined();
    });

    it("shows the cent of a plan worth half a cent", () => {
        const best = selectBestReward(
            [campaign("sub", subscription(fixed(0.005), undefined))],
            { currency: "eur" }
        );

        expect(best?.formatted).toMatch(/^0,01\u00a0€$/);
        expect(best?.parts).toMatchObject({
            integer: "0",
            decimals: ",01",
            unit: "€",
            whole: false,
        });
        expect(best?.upTo).toBe(true);
    });

    it("keeps the share of each payment for a percentage plan", () => {
        const best = selectBestReward(
            [campaign("sub", subscription(percentage(20), percentage(20)))],
            { currency: "eur" }
        );

        expect(best?.formatted).toBe("20 %");
        expect(best?.parts).toMatchObject({ integer: "20", unit: "%" });
        expect(best?.upTo).toBe(true);
    });

    it("prefers the plan worth more over a bigger one-shot reward", () => {
        const best = selectBestReward(
            [
                campaign("one-shot", undefined, fixed(20)),
                campaign("sub", subscription(fixed(10), fixed(5))),
            ],
            { currency: "eur" }
        );

        expect(best?.formatted).toMatch(/^30\u00a0€$/);
    });

    it("leaves a regular campaign's output untouched", () => {
        const best = selectBestReward(
            [campaign("one-shot", undefined, fixed(12))],
            { currency: "eur" }
        );

        expect(best?.formatted).toMatch(/^12\u00a0€$/);
        expect(best?.upTo).toBeUndefined();
        expect(best?.from).toBeUndefined();
        expect(best?.subscription).toBeUndefined();
        expect(isPlanReward(best)).toBe(false);
    });
});
