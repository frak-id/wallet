import { describe, expect, it } from "vitest";
import type {
    EstimatedReward,
    MerchantReward,
    RuleConditions,
    SubscriptionRewards,
} from "../types";
import { selectBestReward, selectDisplayCampaign } from "./select";

const NOW = new Date("2025-01-15T00:00:00Z");

const fixed = (eur: number): EstimatedReward => ({
    payoutType: "fixed",
    amount: { amount: eur, eurAmount: eur, usdAmount: eur, gbpAmount: eur },
});

const plan = (first: number, renewal: number): SubscriptionRewards => ({
    steps: [
        { from: 1, to: 1, referrer: fixed(first) },
        { from: 2, to: 5, referrer: fixed(renewal) },
    ],
});

const excludeSubscriptions: RuleConditions = [
    { field: "purchase.isSubscription", operator: "neq", value: true },
];

function campaign(opts: {
    id: string;
    eur: number;
    plan?: SubscriptionRewards;
    conditions?: RuleConditions;
    interactionTypeKey?: MerchantReward["interactionTypeKey"];
    expiresAt?: string;
}): MerchantReward {
    return {
        campaignId: opts.id,
        name: opts.id,
        interactionTypeKey: opts.interactionTypeKey ?? "purchase",
        conditions: opts.conditions ?? [],
        referrer: fixed(opts.eur),
        subscription: opts.plan,
        expiresAt: opts.expiresAt,
    };
}

const subscriptionCampaign = (id: string, eur = 5) =>
    campaign({ id, eur, plan: plan(eur, eur) });

const idOf = (
    rewards: MerchantReward[],
    rewardKind?: "subscription" | "purchase"
) =>
    selectDisplayCampaign(rewards, { now: NOW, rewardKind })?.campaign
        .campaignId;

describe("selectDisplayCampaign with rewardKind 'purchase'", () => {
    it("never selects a subscription campaign, however rich", () => {
        expect(
            idOf(
                [
                    subscriptionCampaign("plan", 50),
                    campaign({ id: "one-time", eur: 3 }),
                ],
                "purchase"
            )
        ).toBe("one-time");
    });

    it("selects nothing when only subscription campaigns exist", () => {
        expect(
            idOf([subscriptionCampaign("plan", 50)], "purchase")
        ).toBeUndefined();
    });

    it("keeps a regular campaign that excludes subscription orders", () => {
        expect(
            idOf(
                [
                    subscriptionCampaign("plan", 50),
                    campaign({
                        id: "plain",
                        eur: 3,
                        conditions: excludeSubscriptions,
                    }),
                ],
                "purchase"
            )
        ).toBe("plain");
    });
});

describe("selectDisplayCampaign with rewardKind 'subscription'", () => {
    it("prefers a subscription campaign over a richer regular one", () => {
        expect(
            idOf(
                [
                    campaign({ id: "one-time", eur: 40 }),
                    subscriptionCampaign("plan", 5),
                ],
                "subscription"
            )
        ).toBe("plan");
    });

    it("ranks by value among subscription campaigns", () => {
        expect(
            idOf(
                [
                    subscriptionCampaign("low", 2),
                    subscriptionCampaign("high", 9),
                ],
                "subscription"
            )
        ).toBe("high");
    });

    it("falls back to a regular campaign a subscription checkout also earns", () => {
        expect(
            idOf([campaign({ id: "one-time", eur: 8 })], "subscription")
        ).toBe("one-time");
    });

    it("never falls back to a campaign excluding subscription orders", () => {
        expect(
            idOf(
                [
                    campaign({
                        id: "plain",
                        eur: 8,
                        conditions: excludeSubscriptions,
                    }),
                ],
                "subscription"
            )
        ).toBeUndefined();
    });

    it("reads the exclusion through nested all-groups and `eq false`", () => {
        const excluded = (conditions: RuleConditions) =>
            idOf(
                [campaign({ id: "plain", eur: 8, conditions })],
                "subscription"
            );

        expect(
            excluded({
                logic: "all",
                conditions: [
                    {
                        logic: "all",
                        conditions: [
                            {
                                field: "purchase.isSubscription",
                                operator: "eq",
                                value: false,
                            },
                        ],
                    },
                ],
            })
        ).toBeUndefined();
    });

    it("does not read an exclusion an any-group makes optional", () => {
        expect(
            idOf(
                [
                    campaign({
                        id: "plain",
                        eur: 8,
                        conditions: {
                            logic: "any",
                            conditions: excludeSubscriptions,
                        },
                    }),
                ],
                "subscription"
            )
        ).toBe("plain");
    });

    it("falls back when the only subscription campaign has expired", () => {
        expect(
            idOf(
                [
                    campaign({
                        id: "old-plan",
                        eur: 50,
                        plan: plan(50, 50),
                        expiresAt: "2025-01-01T00:00:00Z",
                    }),
                    campaign({ id: "one-time", eur: 3 }),
                ],
                "subscription"
            )
        ).toBe("one-time");
    });

    it("keeps the live campaign ahead of an upcoming plan", () => {
        const upcomingPlan = campaign({
            id: "upcoming-plan",
            eur: 50,
            plan: plan(50, 50),
            conditions: [
                {
                    field: "time.timestamp",
                    operator: "gte",
                    value: Math.floor(
                        new Date("2025-03-01T00:00:00Z").getTime() / 1000
                    ),
                },
            ],
        });
        const result = selectDisplayCampaign(
            [upcomingPlan, campaign({ id: "live", eur: 3 })],
            { now: NOW, rewardKind: "subscription" }
        );
        expect(result?.campaign.campaignId).toBe("live");
        expect(result?.status).toBe("live");
    });

    it("prefers the subscription campaign among upcoming ones too", () => {
        const startsLater: RuleConditions = [
            {
                field: "time.timestamp",
                operator: "gte",
                value: Math.floor(
                    new Date("2025-03-01T00:00:00Z").getTime() / 1000
                ),
            },
        ];
        const result = selectDisplayCampaign(
            [
                campaign({
                    id: "one-time",
                    eur: 3,
                    conditions: [
                        {
                            field: "time.timestamp",
                            operator: "gte",
                            value: Math.floor(
                                new Date("2025-02-01T00:00:00Z").getTime() /
                                    1000
                            ),
                        },
                    ],
                }),
                campaign({
                    id: "plan",
                    eur: 3,
                    plan: plan(3, 3),
                    conditions: startsLater,
                }),
            ],
            { now: NOW, rewardKind: "subscription" }
        );
        expect(result?.status).toBe("upcoming");
        expect(result?.campaign.campaignId).toBe("plan");
    });

    it("lets a product-scope match outrank the reward kind", () => {
        const scopedPlan: MerchantReward = {
            ...subscriptionCampaign("scoped-plan", 50),
            productScope: [{ field: "sku", operator: "eq", value: "OTHER" }],
        };
        const result = selectDisplayCampaign(
            [scopedPlan, campaign({ id: "one-time", eur: 3 })],
            { now: NOW, rewardKind: "subscription", products: [{ sku: "A" }] }
        );
        expect(result?.campaign.campaignId).toBe("one-time");
    });

    it("leaves campaigns of other interactions out of the exclusion rule", () => {
        expect(
            idOf(
                [
                    campaign({
                        id: "referral",
                        eur: 4,
                        interactionTypeKey: "referral",
                        conditions: excludeSubscriptions,
                    }),
                ],
                "subscription"
            )
        ).toBe("referral");
    });
});

describe("selectDisplayCampaign without rewardKind", () => {
    it("keeps picking the best of every campaign", () => {
        expect(
            idOf([
                campaign({ id: "one-time", eur: 40 }),
                subscriptionCampaign("plan", 5),
            ])
        ).toBe("one-time");
        expect(
            idOf([
                campaign({ id: "one-time", eur: 4 }),
                subscriptionCampaign("plan", 5),
            ])
        ).toBe("plan");
    });
});

describe("selectBestReward with a rewardKind", () => {
    it("words the selected campaign only", () => {
        const rewards = [
            campaign({ id: "one-time", eur: 7 }),
            subscriptionCampaign("plan", 6),
        ];

        const oneTime = selectBestReward(rewards, {
            now: NOW,
            currency: "eur",
            rewardKind: "purchase",
        });
        const subscription = selectBestReward(rewards, {
            now: NOW,
            currency: "eur",
            rewardKind: "subscription",
        });

        expect(oneTime?.subscription).toBeUndefined();
        expect(oneTime?.formatted).toMatch(/^7\u00a0€$/);
        expect(subscription?.upTo).toBe(true);
        expect(subscription?.formatted).toMatch(/^30\u00a0€$/);
    });
});

describe("selectBestReward with rewardKind 'subscription' and an audience", () => {
    it("prefers a regular campaign paying the referee over a referrer-only plan", () => {
        const best = selectBestReward(
            [
                subscriptionCampaign("plan", 50),
                { ...campaign({ id: "one-time", eur: 3 }), referee: fixed(2) },
            ],
            { now: NOW, rewardKind: "subscription", audience: "referee" }
        );

        expect(best?.subscription).toBeUndefined();
        expect(best?.formatted).toContain("2");
    });
});
