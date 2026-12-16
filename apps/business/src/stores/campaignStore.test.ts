import {
    describe,
    expect,
    type TestContext,
    test,
} from "@/tests/vitest-fixtures";
import type { CampaignDraft } from "./campaignStore";
import {
    applyGoalTrigger,
    buildApiPayload,
    campaignToDraft,
    getExcludeSubscriptions,
    getMinPurchaseAmount,
    getProductScopeCondition,
    getReferralOnly,
    getStartDate,
    isNegativeProductScope,
    setExcludeSubscriptions,
    setMinPurchaseAmount,
    setProductScope,
    setReferralOnly,
    setStartDate,
    toggleCondition,
    triggerForGoal,
} from "./campaignStore";

const REFERRAL_CONDITION = {
    field: "attribution.referrerIdentityGroupId",
    operator: "exists" as const,
    value: true,
};

const mockCampaignDraft: CampaignDraft = {
    merchantId: "mock-merchant-id",
    name: "Test Campaign",
    rule: {
        trigger: "purchase",
        conditions: [REFERRAL_CONDITION],
        rewards: [
            {
                recipient: "referrer",
                type: "token",
                amountType: "fixed",
                amount: 10,
            },
        ],
    },
    metadata: {
        goal: "awareness",
        specialCategories: [],
        territories: ["US", "FR"],
    },
    budgetConfig: [
        {
            label: "Monthly",
            durationInSeconds: 2592000,
            amount: 100,
        },
    ],
    expiresAt: "2024-12-31T00:00:00.000Z",
    priority: 0,
};

describe("campaignStore", () => {
    describe("initial state", () => {
        test("should have correct initial values", ({
            freshCampaignStore,
        }: TestContext) => {
            const state = freshCampaignStore.getState();

            expect(state.isSuccess).toBe(false);
            expect(state.draft.name).toBe("");
            expect(state.draft.rule.trigger).toBe("purchase");
            expect(state.draft.metadata.goal).toBeUndefined();
            // Referral-only is the default, encoded as a rule condition.
            expect(getReferralOnly(state.draft.rule)).toBe(true);
        });
    });

    describe("setDraft", () => {
        test("should update draft data", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);

            expect(freshCampaignStore.getState().draft).toEqual(
                mockCampaignDraft
            );
        });

        test("should persist draft data", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);

            const stored = localStorage.getItem("campaign-draft-v6");
            expect(stored).toBeTruthy();
        });
    });

    describe("updateDraft", () => {
        test("should update draft with function", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);
            freshCampaignStore
                .getState()
                .updateDraft((d) => ({ ...d, name: "Updated Title" }));

            expect(freshCampaignStore.getState().draft.name).toBe(
                "Updated Title"
            );
        });

        test("should preserve other fields when updating", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);
            freshCampaignStore
                .getState()
                .updateDraft((d) => ({ ...d, name: "New Name" }));

            expect(freshCampaignStore.getState().draft.merchantId).toBe(
                "mock-merchant-id"
            );
            expect(freshCampaignStore.getState().draft.priority).toBe(0);
        });
    });

    describe("setSuccess", () => {
        test("should set isSuccess to true", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setSuccess(true);

            expect(freshCampaignStore.getState().isSuccess).toBe(true);
        });
    });

    describe("reset", () => {
        test("should reset all state to initial values", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);
            freshCampaignStore.getState().setSuccess(true);

            freshCampaignStore.getState().reset();

            const state = freshCampaignStore.getState();
            expect(state.isSuccess).toBe(false);
            expect(state.draft.name).toBe("");
            expect(state.draft.rule.trigger).toBe("purchase");
        });
    });

    describe("persistence", () => {
        test("should persist draft", ({ freshCampaignStore }: TestContext) => {
            freshCampaignStore.getState().setDraft(mockCampaignDraft);

            const stored = localStorage.getItem("campaign-draft-v6");
            expect(stored).toBeTruthy();

            const parsed = JSON.parse(stored || "{}");
            expect(parsed.state.draft).toBeDefined();
        });

        test("should not persist isSuccess", ({
            freshCampaignStore,
        }: TestContext) => {
            freshCampaignStore.getState().setSuccess(true);

            const stored = localStorage.getItem("campaign-draft-v6");
            if (stored) {
                const parsed = JSON.parse(stored);
                expect(parsed.state.isSuccess).toBeUndefined();
            }
        });
    });
});

describe("rule condition helpers", () => {
    test("toggleCondition names the conditions the wizard toggles write, and nothing else", () => {
        expect(toggleCondition(REFERRAL_CONDITION)).toBe("referralOnly");
        expect(
            toggleCondition({
                field: "purchase.isSubscription",
                operator: "neq",
                value: true,
            })
        ).toBe("subscriptionsExcluded");
        expect(
            toggleCondition({
                field: "purchase.amount",
                operator: "gte",
                value: 20,
            })
        ).toBeUndefined();
        expect(
            toggleCondition({
                field: "purchase.isSubscription",
                operator: "eq",
                value: true,
            })
        ).toBeUndefined();
    });

    test("getReferralOnly reflects the referral condition", () => {
        expect(getReferralOnly(mockCampaignDraft.rule)).toBe(true);
        const without = setReferralOnly(mockCampaignDraft.rule, false);
        expect(getReferralOnly(without)).toBe(false);
    });

    test("setReferralOnly adds/removes only the referral condition", () => {
        const base = {
            ...mockCampaignDraft.rule,
            conditions: [
                { field: "user.country", operator: "eq" as const, value: "US" },
            ],
        };
        const on = setReferralOnly(base, true);
        expect(getReferralOnly(on)).toBe(true);
        // Unrelated condition preserved.
        expect(on.conditions).toEqual(
            expect.arrayContaining([
                { field: "user.country", operator: "eq", value: "US" },
            ])
        );
        const off = setReferralOnly(on, false);
        expect(getReferralOnly(off)).toBe(false);
        expect(off.conditions).toEqual([
            { field: "user.country", operator: "eq", value: "US" },
        ]);
    });

    test("get/setMinPurchaseAmount round-trips through conditions", () => {
        expect(getMinPurchaseAmount(mockCampaignDraft.rule)).toBe(0);
        const withMin = setMinPurchaseAmount(mockCampaignDraft.rule, 25);
        expect(getMinPurchaseAmount(withMin)).toBe(25);
        // 0 removes the condition.
        const cleared = setMinPurchaseAmount(withMin, 0);
        expect(getMinPurchaseAmount(cleared)).toBe(0);
    });

    test("get/setStartDate round-trips an ISO string", () => {
        expect(getStartDate(mockCampaignDraft.rule)).toBeUndefined();
        const iso = "2024-06-01T00:00:00.000Z";
        const withStart = setStartDate(mockCampaignDraft.rule, iso);
        expect(getStartDate(withStart)).toBe(iso);
        const cleared = setStartDate(withStart, undefined);
        expect(getStartDate(cleared)).toBeUndefined();
    });
});

describe("buildApiPayload", () => {
    test("passes the draft through near-identity", () => {
        const result = buildApiPayload(mockCampaignDraft);

        expect(result.merchantId).toBe(mockCampaignDraft.merchantId);
        expect(result.name).toBe(mockCampaignDraft.name);
        expect(result.rule).toEqual(mockCampaignDraft.rule);
        expect(result.metadata).toEqual(mockCampaignDraft.metadata);
        expect(result.budgetConfig).toEqual(mockCampaignDraft.budgetConfig);
        expect(result.expiresAt).toBe(mockCampaignDraft.expiresAt);
        expect(result.priority).toBe(mockCampaignDraft.priority);
    });

    test("does not send rewardToken as a top-level field", () => {
        const result = buildApiPayload({
            ...mockCampaignDraft,
            rewardToken: "0x1234567890123456789012345678901234567890",
        });
        expect("rewardToken" in result).toBe(false);
    });

    test("does not mutate rule conditions", () => {
        const result = buildApiPayload(mockCampaignDraft);
        expect(result.rule.conditions).toBe(mockCampaignDraft.rule.conditions);
    });
});

describe("campaignToDraft", () => {
    test("should convert campaign to draft", () => {
        const campaign = {
            id: "campaign-123",
            merchantId: "merchant-456",
            name: "Test Campaign",
            rule: {
                trigger: "purchase" as const,
                conditions: [REFERRAL_CONDITION],
                rewards: [
                    {
                        recipient: "referrer" as const,
                        type: "token" as const,
                        amountType: "fixed" as const,
                        amount: 10,
                        token: "0xabcabcabcabcabcabcabcabcabcabcabcabcabca" as const,
                    },
                ],
            },
            metadata: {
                goal: "awareness" as const,
                specialCategories: [],
                territories: ["US"],
            },
            budgetConfig: [
                { label: "Daily", amount: 50, durationInSeconds: 86400 },
            ],
            expiresAt: "2024-12-31T23:59:59.000Z",
            priority: 1,
        };

        const result = campaignToDraft(campaign);

        expect(result.id).toBe("campaign-123");
        expect(result.merchantId).toBe("merchant-456");
        expect(result.name).toBe("Test Campaign");
        expect(result.rule).toEqual(campaign.rule);
        expect(result.metadata).toEqual(campaign.metadata);
        expect(result.budgetConfig).toEqual(campaign.budgetConfig);
        expect(result.expiresAt).toBe("2024-12-31T23:59:59.000Z");
        expect(result.priority).toBe(1);
        // rewardToken derived from the first reward carrying a token.
        expect(result.rewardToken).toBe(
            "0xabcabcabcabcabcabcabcabcabcabcabcabcabca"
        );
    });

    test("should handle null metadata/budget/expiresAt", () => {
        const campaign = {
            id: "campaign-123",
            merchantId: "merchant-456",
            name: "Test Campaign",
            rule: {
                trigger: "purchase" as const,
                conditions: [],
                rewards: [],
            },
            metadata: null,
            budgetConfig: null,
            expiresAt: null,
            priority: 0,
        };

        const result = campaignToDraft(campaign);

        expect(result.metadata).toEqual({
            goal: undefined,
            specialCategories: [],
            territories: [],
        });
        expect(result.budgetConfig).toEqual([]);
        expect(result.expiresAt).toBeUndefined();
        expect(result.rewardToken).toBeUndefined();
    });

    const withRewardToken = (token: string) => ({
        id: "campaign-123",
        merchantId: "merchant-456",
        name: "Test Campaign",
        rule: {
            trigger: "purchase" as const,
            conditions: [REFERRAL_CONDITION],
            rewards: [
                {
                    recipient: "referrer" as const,
                    type: "token" as const,
                    amountType: "fixed" as const,
                    amount: 10,
                    token: token as `0x${string}`,
                },
            ],
        },
        priority: 0,
    });

    test("drops rewardToken when it equals the merchant default", () => {
        const token = "0xabcabcabcabcabcabcabcabcabcabcabcabcabca";
        const result = campaignToDraft(withRewardToken(token), token);

        expect(result.rewardToken).toBeUndefined();
    });

    test("matches the merchant default case-insensitively", () => {
        const result = campaignToDraft(
            withRewardToken("0xABCABCABCABCABCABCABCABCABCABCABCABCABCA"),
            "0xabcabcabcabcabcabcabcabcabcabcabcabcabca"
        );

        expect(result.rewardToken).toBeUndefined();
    });

    test("keeps rewardToken when it differs from the merchant default", () => {
        const token = "0xabcabcabcabcabcabcabcabcabcabcabcabcabca";
        const result = campaignToDraft(
            withRewardToken(token),
            "0x1111111111111111111111111111111111111111"
        );

        expect(result.rewardToken).toBe(token);
    });
});

describe("product scope", () => {
    const withScope = (
        productScope: CampaignDraft["rule"]["productScope"]
    ) => ({
        ...mockCampaignDraft.rule,
        productScope,
    });

    test("reads a single flat condition", () => {
        const condition = {
            field: "sku",
            operator: "in" as const,
            value: ["A-S"],
        };
        expect(getProductScopeCondition(withScope([condition]))).toEqual(
            condition
        );
    });

    test("treats a multi-condition scope as uneditable", () => {
        const rule = withScope([
            { field: "sku", operator: "eq" as const, value: "A" },
            { field: "quantity", operator: "gte" as const, value: 2 },
        ]);
        expect(getProductScopeCondition(rule)).toBeUndefined();
    });

    test("an absent scope reads as no condition", () => {
        expect(
            getProductScopeCondition(mockCampaignDraft.rule)
        ).toBeUndefined();
    });

    // A group carries a `logic` the flat form can't express. Unwrapping a
    // single-condition `none` group would read it as its own opposite and
    // save it back positively, inverting which products the campaign covers.
    test("never unwraps a group, so a `none` scope keeps its negation", () => {
        const rule = withScope({
            logic: "none" as const,
            conditions: [
                { field: "sku", operator: "eq" as const, value: "CHEAP" },
            ],
        });
        expect(getProductScopeCondition(rule)).toBeUndefined();
        expect(isNegativeProductScope(rule.productScope)).toBe(true);
    });

    test("setProductScope removes the key when cleared", () => {
        const rule = withScope([
            { field: "sku", operator: "eq" as const, value: "A" },
        ]);
        expect(setProductScope(rule, null)).not.toHaveProperty("productScope");
    });

    test("detects negation, including nested `none` groups", () => {
        expect(isNegativeProductScope(undefined)).toBe(false);
        expect(
            isNegativeProductScope([
                { field: "sku", operator: "in", value: ["A"] },
            ])
        ).toBe(false);
        expect(
            isNegativeProductScope([
                { field: "sku", operator: "not_in", value: ["CHEAP"] },
            ])
        ).toBe(true);
        expect(
            isNegativeProductScope({
                logic: "all",
                conditions: [
                    {
                        logic: "none",
                        conditions: [
                            { field: "sku", operator: "eq", value: "CHEAP" },
                        ],
                    },
                ],
            })
        ).toBe(true);
    });
});

describe("goal → trigger", () => {
    test("only the sales and subscription goals are purchase campaigns", () => {
        expect(triggerForGoal("sales")).toBe("purchase");
        expect(triggerForGoal("subscription")).toBe("purchase");
        expect(triggerForGoal("traffic")).toBe("referral");
        expect(triggerForGoal("registration")).toBe("custom");
        // No goal yet ⇒ the draft's default trigger.
        expect(triggerForGoal(undefined)).toBe("purchase");
    });

    test("a sales goal keeps the purchase-only config", () => {
        const draft: CampaignDraft = {
            ...mockCampaignDraft,
            rule: setMinPurchaseAmount(
                {
                    ...mockCampaignDraft.rule,
                    productScope: [
                        { field: "sku", operator: "in", value: ["A"] },
                    ],
                },
                20
            ),
        };
        const next = applyGoalTrigger(draft, "sales");
        expect(next.rule.trigger).toBe("purchase");
        expect(next.rule.productScope).toBeDefined();
        expect(getMinPurchaseAmount(next.rule)).toBe(20);
    });

    // Off a purchase there's no cart to scope, no basket to compute a
    // percentage on, and no minimum purchase — the backend rejects the first
    // and the rest can never match.
    test("leaving sales drops the purchase-only config", () => {
        const draft: CampaignDraft = {
            ...mockCampaignDraft,
            rule: setMinPurchaseAmount(
                {
                    ...mockCampaignDraft.rule,
                    productScope: [
                        { field: "sku", operator: "in", value: ["A"] },
                    ],
                    defaultLockupSeconds: 86400,
                    rewards: [
                        ...mockCampaignDraft.rule.rewards,
                        {
                            recipient: "referee",
                            type: "token",
                            amountType: "percentage",
                            percent: 5,
                            percentOf: "purchase_amount",
                        },
                    ],
                },
                20
            ),
        };

        const next = applyGoalTrigger(draft, "traffic");

        expect(next.metadata.goal).toBe("traffic");
        expect(next.rule.trigger).toBe("referral");
        expect(next.rule).not.toHaveProperty("productScope");
        expect(next.rule.defaultLockupSeconds).toBe(0);
        expect(getMinPurchaseAmount(next.rule)).toBe(0);
        expect(next.rule.rewards).toHaveLength(1);
        expect(next.rule.rewards[0].amountType).toBe("fixed");
    });

    test("leaving sales drops a subscription plan, its ranged rewards and the exclusion", () => {
        const draft: CampaignDraft = {
            ...mockCampaignDraft,
            rule: setExcludeSubscriptions(
                {
                    ...mockCampaignDraft.rule,
                    subscription: { inactivityDays: 30 },
                    rewards: [
                        {
                            recipient: "referrer",
                            type: "token",
                            amountType: "fixed",
                            amount: 5,
                            cycles: { from: 1, to: 1 },
                        },
                    ],
                },
                true
            ),
        };

        const next = applyGoalTrigger(draft, "traffic");

        expect(next.rule).not.toHaveProperty("subscription");
        expect(next.rule.rewards).toEqual([]);
        expect(getExcludeSubscriptions(next.rule)).toBe(false);
    });

    test("the subscription goal opens a plan and clears one-shot rewards", () => {
        const draft: CampaignDraft = {
            ...mockCampaignDraft,
            rule: setExcludeSubscriptions(mockCampaignDraft.rule, true),
        };

        const next = applyGoalTrigger(draft, "subscription");

        expect(next.metadata.goal).toBe("subscription");
        expect(next.rule.trigger).toBe("purchase");
        expect(next.rule.subscription).toEqual({});
        expect(next.rule.rewards).toEqual([]);
        expect(getExcludeSubscriptions(next.rule)).toBe(false);
    });

    test("saving the subscription goal again keeps the plan as configured", () => {
        const draft = applyGoalTrigger(mockCampaignDraft, "subscription");
        const configured: CampaignDraft = {
            ...draft,
            rule: {
                ...draft.rule,
                subscription: { inactivityDays: 30 },
                rewards: [
                    {
                        recipient: "referrer",
                        type: "token",
                        amountType: "fixed",
                        amount: 5,
                        cycles: { from: 1, to: 6 },
                    },
                ],
            },
        };

        expect(applyGoalTrigger(configured, "subscription").rule).toEqual(
            configured.rule
        );
    });

    test("switching from subscription to sales drops the plan and its rewards", () => {
        const draft = applyGoalTrigger(mockCampaignDraft, "subscription");

        const next = applyGoalTrigger(
            {
                ...draft,
                rule: {
                    ...draft.rule,
                    rewards: mockCampaignDraft.rule.rewards.map((reward) => ({
                        ...reward,
                        cycles: { from: 1, to: 3 },
                    })),
                },
            },
            "sales"
        );

        expect(next.rule).not.toHaveProperty("subscription");
        expect(next.rule.rewards).toEqual([]);
    });

    test("referral-only stays untouched across a goal change", () => {
        const next = applyGoalTrigger(mockCampaignDraft, "registration");
        expect(next.rule.trigger).toBe("custom");
        expect(getReferralOnly(next.rule)).toBe(true);
    });
});

describe("exclude subscription orders condition", () => {
    const rule = mockCampaignDraft.rule;

    test("is stored as purchase.isSubscription neq true", () => {
        const next = setExcludeSubscriptions(rule, true);
        expect(next.conditions).toContainEqual({
            field: "purchase.isSubscription",
            operator: "neq",
            value: true,
        });
        expect(getExcludeSubscriptions(next)).toBe(true);
    });

    test("is not duplicated when set twice, and removed when cleared", () => {
        const twice = setExcludeSubscriptions(
            setExcludeSubscriptions(rule, true),
            true
        );
        const flat = Array.isArray(twice.conditions) ? twice.conditions : [];
        expect(
            flat.filter(
                (c) => "field" in c && c.field === "purchase.isSubscription"
            )
        ).toHaveLength(1);
        expect(
            getExcludeSubscriptions(setExcludeSubscriptions(twice, false))
        ).toBe(false);
    });

    test("ignores a different condition on the same field", () => {
        const other = {
            ...rule,
            conditions: [
                {
                    field: "purchase.isSubscription",
                    operator: "eq" as const,
                    value: true,
                },
            ],
        };
        expect(getExcludeSubscriptions(other)).toBe(false);
        expect(setExcludeSubscriptions(other, false).conditions).toEqual(
            other.conditions
        );
    });
});
