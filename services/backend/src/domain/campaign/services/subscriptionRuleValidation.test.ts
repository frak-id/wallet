import { describe, expect, it } from "vitest";
import type { CampaignRuleDefinition, RewardDefinition } from "../types";
import {
    hasUncappedPlanSteps,
    validateSubscriptionBudget,
    validateSubscriptionRule,
} from "./subscriptionRuleValidation";

const fixed = (
    recipient: "referrer" | "referee",
    cycles?: { from: number; to: number }
): RewardDefinition => ({
    recipient,
    type: "token",
    amountType: "fixed",
    amount: 5,
    cycles,
});

const tiered = (cycles: { from: number; to: number }): RewardDefinition => ({
    recipient: "referrer",
    type: "token",
    amountType: "tiered",
    tierField: "purchase.amount",
    tiers: [{ minValue: 0, amount: 2 }],
    cycles,
});

const rule = (
    rewards: RewardDefinition[],
    over: Partial<CampaignRuleDefinition> = {}
): CampaignRuleDefinition => ({
    trigger: "purchase",
    conditions: [],
    rewards,
    subscription: {},
    ...over,
});

describe("validateSubscriptionRule", () => {
    it("accepts the first payment and renewals of each side", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    fixed("referrer", { from: 1, to: 1 }),
                    fixed("referrer", { from: 2, to: 5 }),
                    fixed("referee", { from: 1, to: 24 }),
                ])
            )
        ).toBeNull();
    });

    it("rejects a recipient that is not paid from step 1", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    fixed("referee", { from: 1, to: 3 }),
                    fixed("referrer", { from: 2, to: 4 }),
                ])
            )
        ).toBe(
            "Every recipient of a subscription campaign must be paid from step 1"
        );
    });

    it("allows a gap between the ranges of a recipient paid from step 1", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    fixed("referrer", { from: 1, to: 1 }),
                    fixed("referrer", { from: 4, to: 6 }),
                ])
            )
        ).toBeNull();
    });

    it("requires a range on every reward of a subscription campaign", () => {
        expect(validateSubscriptionRule(rule([fixed("referrer")]))).toContain(
            "needs a cycle range"
        );
    });

    it.each([
        { from: 0, to: 1 },
        { from: 3, to: 2 },
        { from: 1, to: 25 },
        { from: 1.5, to: 2 },
    ])("rejects the range $from to $to", (cycles) => {
        expect(
            validateSubscriptionRule(rule([fixed("referrer", cycles)]))
        ).toContain("Cycle range");
    });

    it("rejects overlapping ranges of one recipient only", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    fixed("referrer", { from: 1, to: 3 }),
                    fixed("referrer", { from: 3, to: 5 }),
                ])
            )
        ).toContain("must not overlap");
        expect(
            validateSubscriptionRule(
                rule([
                    fixed("referrer", { from: 1, to: 3 }),
                    fixed("referee", { from: 1, to: 3 }),
                ])
            )
        ).toBeNull();
    });

    it("forbids referral chaining", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    {
                        ...fixed("referrer", { from: 1, to: 2 }),
                        chaining: { deperditionPerLevel: 50 },
                    },
                ])
            )
        ).toContain("chaining");
    });

    it("forbids a basis a renewal does not have", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    {
                        recipient: "referee",
                        type: "token",
                        amountType: "percentage",
                        percent: 5,
                        percentOf: "matched_items_amount",
                        cycles: { from: 1, to: 2 },
                    },
                ])
            )
        ).toContain("percentage of the cycle payment");
    });

    it.each([
        { stepBy: "cycle" as const },
        { stepBy: "amount" as const, stepAmount: 30 },
        { stepBy: "duration" as const, stepDays: 30 },
    ])("rejects a tiered reward on a $stepBy plan", (subscription) => {
        expect(
            validateSubscriptionRule(
                rule([tiered({ from: 1, to: 1 })], { subscription })
            )
        ).toBe("Subscription campaigns pay fixed or percentage rewards");
    });

    it("only allows subscriptions on the purchase trigger", () => {
        expect(
            validateSubscriptionRule(
                rule([fixed("referrer", { from: 1, to: 1 })], {
                    trigger: "referral",
                })
            )
        ).toContain("purchase trigger");
    });

    it("forbids ranges on a regular campaign", () => {
        expect(
            validateSubscriptionRule(
                rule([fixed("referrer", { from: 1, to: 1 })], {
                    subscription: undefined,
                })
            )
        ).toContain("only valid on a subscription campaign");
    });

    it("leaves a regular campaign without ranges alone", () => {
        expect(
            validateSubscriptionRule(
                rule([fixed("referrer")], { subscription: undefined })
            )
        ).toBeNull();
    });
});

describe("validateSubscriptionRule: step modes", () => {
    const percent = (cycles: {
        from: number;
        to: number;
    }): RewardDefinition => ({
        recipient: "referrer",
        type: "token",
        amountType: "percentage",
        percent: 10,
        percentOf: "purchase_amount",
        cycles,
    });

    it("accepts an amount plan paying a percentage of each step", () => {
        expect(
            validateSubscriptionRule(
                rule([percent({ from: 1, to: 5 })], {
                    subscription: { stepBy: "amount", stepAmount: 30 },
                })
            )
        ).toBeNull();
    });

    it.each([undefined, 0, -5, Number.POSITIVE_INFINITY])(
        "requires a positive step amount (%s)",
        (stepAmount) => {
            expect(
                validateSubscriptionRule(
                    rule([fixed("referrer", { from: 1, to: 2 })], {
                        subscription: { stepBy: "amount", stepAmount },
                    })
                )
            ).toContain("positive stepAmount");
        }
    );

    it("accepts a duration plan with fixed steps and any first payment", () => {
        expect(
            validateSubscriptionRule(
                rule(
                    [
                        percent({ from: 1, to: 1 }),
                        fixed("referrer", { from: 2, to: 12 }),
                    ],
                    { subscription: { stepBy: "duration", stepDays: 30 } }
                )
            )
        ).toBeNull();
    });

    it("pays duration steps in fixed amounts only", () => {
        expect(
            validateSubscriptionRule(
                rule([percent({ from: 1, to: 3 })], {
                    subscription: { stepBy: "duration", stepDays: 30 },
                })
            )
        ).toContain("Duration steps only pay a fixed amount");
    });

    it.each([undefined, 0, 366, 1.5])(
        "requires step days between 1 and 365 (%s)",
        (stepDays) => {
            expect(
                validateSubscriptionRule(
                    rule([fixed("referrer", { from: 1, to: 2 })], {
                        subscription: { stepBy: "duration", stepDays },
                    })
                )
            ).toContain("stepDays between 1 and 365");
        }
    );

    it("refuses a step size that belongs to another mode", () => {
        const rewards = [fixed("referrer", { from: 1, to: 2 })];
        expect(
            validateSubscriptionRule(
                rule(rewards, { subscription: { stepAmount: 30 } })
            )
        ).toContain("Cycle steps");
        expect(
            validateSubscriptionRule(
                rule(rewards, {
                    subscription: {
                        stepBy: "amount",
                        stepAmount: 30,
                        stepDays: 30,
                    },
                })
            )
        ).toContain("do not take stepDays");
        expect(
            validateSubscriptionRule(
                rule(rewards, {
                    subscription: {
                        stepBy: "duration",
                        stepDays: 30,
                        stepAmount: 30,
                    },
                })
            )
        ).toContain("do not take stepAmount");
    });
});

describe("validateSubscriptionRule: amount steps", () => {
    const amountRule = (rewards: RewardDefinition[]) =>
        rule(rewards, { subscription: { stepBy: "amount", stepAmount: 30 } });
    const token = (value: `0x${string}` | undefined): RewardDefinition => ({
        ...fixed("referee", { from: 1, to: 3 }),
        token: value,
    });
    const A = "0x0000000000000000000000000000000000000001";
    const B = "0x0000000000000000000000000000000000000002";

    it("accepts both recipients on the same token", () => {
        expect(
            validateSubscriptionRule(
                amountRule([token(A), { ...token(A), recipient: "referrer" }])
            )
        ).toBeNull();
    });

    it("rejects recipients paid in different tokens", () => {
        expect(
            validateSubscriptionRule(
                amountRule([token(A), { ...token(B), recipient: "referrer" }])
            )
        ).toContain("same token");
        expect(
            validateSubscriptionRule(
                amountRule([
                    token(A),
                    { ...token(undefined), recipient: "referrer" },
                ])
            )
        ).toContain("same token");
    });

    it("counts an unset token as the merchant's default, whatever the case of the address", () => {
        const mixed = amountRule([
            token(A),
            { ...token(undefined), recipient: "referrer" },
        ]);

        expect(validateSubscriptionRule(mixed, A)).toBeNull();
        expect(
            validateSubscriptionRule(
                mixed,
                A.toUpperCase().replace("0X", "0x") as `0x${string}`
            )
        ).toBeNull();
        expect(validateSubscriptionRule(mixed, B)).toContain("same token");
    });

    it.each([
        {},
        { stepBy: "cycle" as const },
        { stepBy: "duration" as const, stepDays: 30 },
    ])("rejects mixed tokens when stepping by $stepBy", (subscription) => {
        expect(
            validateSubscriptionRule(
                rule([token(A), { ...token(B), recipient: "referrer" }], {
                    subscription,
                })
            )
        ).toBe(
            "A subscription plan pays in one token: every reward must use the same token"
        );
    });

    it("rejects one recipient's ranges paid in different tokens", () => {
        expect(
            validateSubscriptionRule(
                rule([
                    { ...fixed("referee", { from: 1, to: 1 }), token: A },
                    { ...fixed("referee", { from: 2, to: 3 }), token: B },
                ])
            )
        ).toContain("same token");
    });
});

describe("hasUncappedPlanSteps", () => {
    const percentage = (maxAmount?: number): RewardDefinition => ({
        recipient: "referee",
        type: "token",
        amountType: "percentage",
        percent: 10,
        percentOf: "purchase_amount",
        maxAmount,
        cycles: { from: 1, to: 3 },
    });

    it("flags a percentage step without a cap", () => {
        expect(hasUncappedPlanSteps(rule([percentage()]))).toBe(true);
        expect(
            hasUncappedPlanSteps(rule([fixed("referrer", { from: 1, to: 2 })]))
        ).toBe(false);
        expect(hasUncappedPlanSteps(rule([percentage(4)]))).toBe(false);
    });

    it("ignores a campaign that is not a plan", () => {
        expect(
            hasUncappedPlanSteps(
                rule([percentage()], { subscription: undefined })
            )
        ).toBe(false);
    });

    it("flags only the payment-priced first step of an amount plan", () => {
        const amountPlan = { stepBy: "amount" as const, stepAmount: 30 };
        const later: RewardDefinition = {
            ...percentage(),
            cycles: { from: 2, to: 5 },
        };

        expect(
            hasUncappedPlanSteps(
                rule([percentage()], { subscription: amountPlan })
            )
        ).toBe(true);
        expect(
            hasUncappedPlanSteps(
                rule([fixed("referee", { from: 1, to: 1 }), later], {
                    subscription: amountPlan,
                })
            )
        ).toBe(false);
    });

    it("flags the later uncapped steps of a cycle plan", () => {
        expect(
            hasUncappedPlanSteps(
                rule([
                    fixed("referee", { from: 1, to: 1 }),
                    { ...percentage(), cycles: { from: 2, to: 5 } },
                ])
            )
        ).toBe(true);
    });
});

describe("validateSubscriptionBudget", () => {
    const plan = rule([
        fixed("referrer", { from: 1, to: 4 }),
        fixed("referee", { from: 1, to: 4 }),
    ]);
    const budget = (
        amount: number,
        durationInSeconds: number | null = null
    ) => [{ label: "total", durationInSeconds, amount }];

    it("accepts a budget that holds one whole plan", () => {
        expect(validateSubscriptionBudget(plan, budget(40))).toBeNull();
    });

    it("rejects a budget smaller than the plan reserves up front", () => {
        expect(validateSubscriptionBudget(plan, budget(39))).toContain(
            "40 is reserved up front"
        );
    });

    it("checks every window, not only the total", () => {
        expect(
            validateSubscriptionBudget(plan, [
                ...budget(1000),
                { label: "daily", durationInSeconds: 86_400, amount: 10 },
            ])
        ).toContain('"daily"');
    });

    it("counts a capped percentage at its cap and an uncapped one at nothing", () => {
        const percentage = (maxAmount?: number): RewardDefinition => ({
            recipient: "referee",
            type: "token",
            amountType: "percentage",
            percent: 10,
            percentOf: "purchase_amount",
            maxAmount,
            cycles: { from: 1, to: 3 },
        });

        expect(
            validateSubscriptionBudget(rule([percentage(4)]), budget(11))
        ).toContain("12 is reserved");
        expect(
            validateSubscriptionBudget(rule([percentage()]), budget(1))
        ).toBeNull();
    });

    describe("amount plans", () => {
        const amountPlan = { stepBy: "amount" as const, stepAmount: 30 };
        const percentage = (
            over: Partial<{
                percent: number;
                minAmount: number;
                maxAmount: number;
            }>,
            cycles: { from: number; to: number }
        ): RewardDefinition => ({
            recipient: "referrer",
            type: "token",
            amountType: "percentage",
            percent: 10,
            percentOf: "purchase_amount",
            cycles,
            ...over,
        });

        it("reserves the exact later steps, as plan creation prices them", () => {
            const plan = rule([percentage({}, { from: 1, to: 3 })], {
                subscription: amountPlan,
            });

            expect(validateSubscriptionBudget(plan, budget(5))).toContain(
                "6 is reserved up front"
            );
            expect(validateSubscriptionBudget(plan, budget(6))).toBeNull();
        });

        it("applies the cap to an exact step, as plan creation does", () => {
            const plan = rule(
                [
                    fixed("referrer", { from: 1, to: 1 }),
                    percentage(
                        { percent: 50, maxAmount: 5 },
                        { from: 2, to: 2 }
                    ),
                ],
                { subscription: amountPlan }
            );

            expect(validateSubscriptionBudget(plan, budget(9))).toContain(
                "10 is reserved up front"
            );
        });

        it("applies the minimum to an exact step", () => {
            const plan = rule(
                [
                    fixed("referrer", { from: 1, to: 1 }),
                    percentage(
                        { percent: 1, minAmount: 2 },
                        { from: 2, to: 4 }
                    ),
                ],
                { subscription: amountPlan }
            );

            expect(validateSubscriptionBudget(plan, budget(10))).toContain(
                "11 is reserved up front"
            );
        });

        it("counts a capped first step at its cap and the exact later steps in full", () => {
            const plan = rule(
                [percentage({ maxAmount: 4 }, { from: 1, to: 3 })],
                { subscription: amountPlan }
            );

            expect(validateSubscriptionBudget(plan, budget(9))).toContain(
                "10 is reserved up front"
            );
        });

        it("demands 70 for 1 on step 1 then 10 percent of 30 on steps 2 to 24", () => {
            const plan = rule(
                [
                    {
                        ...fixed("referrer", { from: 1, to: 1 }),
                        amount: 1,
                    },
                    percentage({}, { from: 2, to: 24 }),
                ],
                { subscription: amountPlan }
            );

            expect(validateSubscriptionBudget(plan, budget(69))).toContain(
                "70 is reserved up front"
            );
            expect(validateSubscriptionBudget(plan, budget(70))).toBeNull();
        });

        it("keeps a cycle plan's later percentage steps at their cap", () => {
            const plan = rule([
                fixed("referrer", { from: 1, to: 1 }),
                percentage({}, { from: 2, to: 24 }),
            ]);

            expect(validateSubscriptionBudget(plan, budget(5))).toBeNull();
        });
    });

    it("leaves a campaign without a plan alone", () => {
        expect(
            validateSubscriptionBudget(
                { trigger: "purchase", conditions: [], rewards: [] },
                budget(0)
            )
        ).toBeNull();
    });
});
