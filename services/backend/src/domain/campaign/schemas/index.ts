import { t } from "@backend-utils";
import {
    REWARD_LOCKUP,
    SUBSCRIPTION_PLAN,
} from "@frak-labs/app-essentials/constants/rewards";
import type { Static, TSchema } from "elysia";
import { DistributionStatusSchema } from "../../campaign-bank/schemas";
import { RewardPromotionSchema } from "../../promotion/schemas";
import {
    AssetTypeSchema,
    type InteractionType,
    InteractionTypeSchema,
    RecipientTypeSchema,
    type SubscriptionStepBy,
    SubscriptionStepBySchema,
    subscriptionStepBy,
} from "../../rewards/schemas";

export { type SubscriptionStepBy, subscriptionStepBy };

export const CampaignStatusSchema = t.Union([
    t.Literal("draft"),
    t.Literal("active"),
    t.Literal("paused"),
    t.Literal("archived"),
]);
export type CampaignStatus = Static<typeof CampaignStatusSchema>;

export const CampaignTriggerSchema = InteractionTypeSchema;
export type CampaignTrigger = InteractionType;

export const ConditionOperatorSchema = t.Union([
    t.Literal("eq"),
    t.Literal("neq"),
    t.Literal("gt"),
    t.Literal("gte"),
    t.Literal("lt"),
    t.Literal("lte"),
    t.Literal("in"),
    t.Literal("not_in"),
    t.Literal("contains"),
    t.Literal("starts_with"),
    t.Literal("ends_with"),
    t.Literal("exists"),
    t.Literal("not_exists"),
    t.Literal("between"),
]);
export type ConditionOperator = Static<typeof ConditionOperatorSchema>;

const RuleConditionValue = t.Union([
    t.String(),
    t.Number(),
    t.Boolean(),
    t.Null(),
    t.Array(t.Union([t.String(), t.Number(), t.Boolean()])),
]);

export const RuleConditionSchema = t.Object({
    field: t.String(),
    operator: ConditionOperatorSchema,
    value: RuleConditionValue,
    valueTo: t.Optional(RuleConditionValue),
});
export type RuleCondition = Static<typeof RuleConditionSchema>;

// Recursive schema - t.Recursive required for self-referential ConditionGroup.
// The `$id` is a full JSON pointer on purpose: TypeBox emits the self-reference
// verbatim as `{ $ref: <$id> }`, so a bare `"ConditionGroup"` leaks into the
// OpenAPI document as a dangling ref that codegen cannot resolve. Using the
// pointer makes every emitted ref target `components.schemas.ConditionGroup`,
// which `scripts/generate-openapi.ts` registers as an Elysia model.
// Runtime validation is unaffected: TypeBox resolves recursion via the `$id`
// string identity, whatever that string happens to be.
export const CONDITION_GROUP_SCHEMA_ID = "ConditionGroup";
export const ConditionGroupSchema: TSchema = t.Recursive(
    (Self) =>
        t.Object({
            logic: t.Union([
                t.Literal("all"),
                t.Literal("any"),
                t.Literal("none"),
            ]),
            conditions: t.Array(t.Union([RuleConditionSchema, Self])),
        }),
    { $id: `#/components/schemas/${CONDITION_GROUP_SCHEMA_ID}` }
);

export type ConditionGroup = {
    logic: "all" | "any" | "none";
    conditions: Array<RuleCondition | ConditionGroup>;
};

export const RuleConditionsSchema = t.Union([
    t.Array(RuleConditionSchema),
    ConditionGroupSchema,
]);
export type RuleConditions = RuleCondition[] | ConditionGroup;

export const RewardChainingSchema = t.Object({
    deperditionPerLevel: t.Number(),
    maxDepth: t.Optional(t.Number()),
});
export type RewardChaining = Static<typeof RewardChainingSchema>;

// Each tier pays either a flat token `amount` or a `percent` of the matched
// tierField value (exactly one of the two; enforced at publish time since
// union validation alone won't reject a tier carrying both).
export const RewardTierSchema = t.Union([
    t.Object({
        minValue: t.Number(),
        maxValue: t.Optional(t.Number()),
        amount: t.Number(),
    }),
    t.Object({
        minValue: t.Number(),
        maxValue: t.Optional(t.Number()),
        percent: t.Number(),
    }),
]);
export type RewardTier = Static<typeof RewardTierSchema>;

export const MAX_REWARD_CYCLES = SUBSCRIPTION_PLAN.MAX_STEPS;

// Billing cycles a reward definition pays for, both ends included: a
// subscription campaign pays one step per paid cycle.
const RewardCyclesSchema = t.Object({
    from: t.Integer({ minimum: 1, maximum: MAX_REWARD_CYCLES }),
    to: t.Integer({ minimum: 1, maximum: MAX_REWARD_CYCLES }),
});

const FixedRewardDefinitionSchema = t.Object({
    recipient: RecipientTypeSchema,
    type: AssetTypeSchema,
    amountType: t.Literal("fixed"),
    amount: t.Number(),
    token: t.Optional(t.Hex()),
    description: t.Optional(t.String()),
    chaining: t.Optional(RewardChainingSchema),
    cycles: t.Optional(RewardCyclesSchema),
});
export type FixedRewardDefinition = Static<typeof FixedRewardDefinitionSchema>;

const PercentageRewardDefinitionSchema = t.Object({
    recipient: RecipientTypeSchema,
    type: AssetTypeSchema,
    amountType: t.Literal("percentage"),
    percent: t.Number(),
    percentOf: t.Union([
        t.Literal("purchase_amount"),
        t.Literal("matched_items_amount"),
    ]),
    maxAmount: t.Optional(t.Number()),
    minAmount: t.Optional(t.Number()),
    token: t.Optional(t.Hex()),
    description: t.Optional(t.String()),
    chaining: t.Optional(RewardChainingSchema),
    cycles: t.Optional(RewardCyclesSchema),
});
export type PercentageRewardDefinition = Static<
    typeof PercentageRewardDefinitionSchema
>;

const TieredRewardDefinitionSchema = t.Object({
    recipient: RecipientTypeSchema,
    type: AssetTypeSchema,
    amountType: t.Literal("tiered"),
    tierField: t.String(),
    tiers: t.Array(RewardTierSchema),
    token: t.Optional(t.Hex()),
    description: t.Optional(t.String()),
    chaining: t.Optional(RewardChainingSchema),
    cycles: t.Optional(RewardCyclesSchema),
});
export type TieredRewardDefinition = Static<
    typeof TieredRewardDefinitionSchema
>;

export const RewardDefinitionSchema = t.Union([
    FixedRewardDefinitionSchema,
    PercentageRewardDefinitionSchema,
    TieredRewardDefinitionSchema,
]);
export type RewardDefinition = Static<typeof RewardDefinitionSchema>;

export const DEFAULT_SUBSCRIPTION_INACTIVITY_DAYS =
    SUBSCRIPTION_PLAN.DEFAULT_INACTIVITY_DAYS;
const MAX_SUBSCRIPTION_INACTIVITY_DAYS = SUBSCRIPTION_PLAN.MAX_INACTIVITY_DAYS;
export const MAX_SUBSCRIPTION_STEP_DAYS = SUBSCRIPTION_PLAN.MAX_STEP_DAYS;

/**
 * Switches a purchase campaign to progressive subscription rewards: it matches
 * subscription checkouts only, which pay step 1; `stepBy` earns the others.
 */
const SubscriptionRuleSchema = t.Object({
    /** Days without a counted cycle before the unpaid steps expire. */
    inactivityDays: t.Optional(
        t.Integer({
            minimum: 1,
            maximum: MAX_SUBSCRIPTION_INACTIVITY_DAYS,
        })
    ),
    /** Defaults to `cycle`. */
    stepBy: t.Optional(SubscriptionStepBySchema),
    /** `amount` only: paid after the first cycle per step, in reward-token units. */
    stepAmount: t.Optional(t.Number({ exclusiveMinimum: 0 })),
    /** `duration` only: days of active subscription per step. */
    stepDays: t.Optional(
        t.Integer({ minimum: 1, maximum: MAX_SUBSCRIPTION_STEP_DAYS })
    ),
});
export type SubscriptionRule = Static<typeof SubscriptionRuleSchema>;

export const CampaignRuleDefinitionSchema = t.Object({
    trigger: CampaignTriggerSchema,
    conditions: RuleConditionsSchema,
    /**
     * Optional per-item scope: the campaign only matches purchases with at
     * least one line item satisfying these conditions (evaluated with the item,
     * not the full context, as the root). Only meaningful for `purchase`.
     */
    productScope: t.Optional(RuleConditionsSchema),
    rewards: t.Array(RewardDefinitionSchema),
    pendingRewardExpirationDays: t.Optional(t.Number()),
    /**
     * Number of seconds a reward stays locked before settlement. `0`
     * disables the lockup. Range capped by `REWARD_LOCKUP.MAX_SECONDS`.
     */
    defaultLockupSeconds: t.Optional(
        t.Number({ minimum: 0, maximum: REWARD_LOCKUP.MAX_SECONDS })
    ),
    maxRewardsPerUser: t.Optional(t.Number()),
    merchantMaxRewardsPerUser: t.Optional(t.Number()),
    /** Rewards are created held and pay only once something releases them. */
    holdUntilReleased: t.Optional(t.Boolean()),
    subscription: t.Optional(SubscriptionRuleSchema),
});
// Manual type def needed - recursive ConditionGroupSchema breaks Static<> inference
export type CampaignRuleDefinition = {
    trigger: CampaignTrigger;
    conditions: RuleConditions;
    productScope?: RuleConditions;
    rewards: RewardDefinition[];
    pendingRewardExpirationDays?: number;
    defaultLockupSeconds?: number;
    maxRewardsPerUser?: number;
    merchantMaxRewardsPerUser?: number;
    holdUntilReleased?: boolean;
    subscription?: SubscriptionRule;
};

const BudgetConfigItemSchema = t.Object({
    label: t.String(),
    durationInSeconds: t.Union([t.Number(), t.Null()]),
    amount: t.Number(),
});
export type BudgetConfigItem = Static<typeof BudgetConfigItemSchema>;

const BudgetUsedItemSchema = t.Object({
    resetAt: t.Optional(t.String()),
    used: t.Number(),
});

const BudgetUsedSchema = t.Record(t.String(), BudgetUsedItemSchema);
export type BudgetUsed = Static<typeof BudgetUsedSchema>;

export const BudgetConfigSchema = t.Array(BudgetConfigItemSchema);
export type BudgetConfig = Static<typeof BudgetConfigSchema>;

const CampaignGoalSchema = t.Union([
    t.Literal("awareness"),
    t.Literal("traffic"),
    t.Literal("registration"),
    t.Literal("sales"),
    t.Literal("subscription"),
    t.Literal("retention"),
]);
export type CampaignGoal = Static<typeof CampaignGoalSchema>;

const SpecialCategorySchema = t.Union([
    t.Literal("credit"),
    t.Literal("jobs"),
    t.Literal("housing"),
    t.Literal("social"),
]);
export type SpecialCategory = Static<typeof SpecialCategorySchema>;

export const CampaignMetadataSchema = t.Object({
    goal: t.Optional(CampaignGoalSchema),
    specialCategories: t.Optional(t.Array(SpecialCategorySchema)),
    territories: t.Optional(t.Array(t.String())),
});
export type CampaignMetadata = Static<typeof CampaignMetadataSchema>;

const EstimatedRewardTierSchema = t.Union([
    t.Object({
        minValue: t.Number(),
        maxValue: t.Optional(t.Number()),
        amount: t.TokenAmount,
    }),
    // .anyOf[1] is RewardTierSchema's percent branch, byte-identical here —
    // reuse it so the two can't drift (only the amount branch differs).
    RewardTierSchema.anyOf[1],
]);

const FixedEstimatedRewardSchema = t.Object({
    payoutType: t.Literal("fixed"),
    amount: t.TokenAmount,
});

const PercentageEstimatedRewardSchema = t.Object({
    payoutType: t.Literal("percentage"),
    percent: t.Number(),
    percentOf: t.String(),
    maxAmount: t.Optional(t.TokenAmount),
    minAmount: t.Optional(t.TokenAmount),
});

const TieredEstimatedRewardSchema = t.Object({
    payoutType: t.Literal("tiered"),
    tierField: t.String(),
    tiers: t.Array(EstimatedRewardTierSchema),
});

const EstimatedRewardSchema = t.Union([
    FixedEstimatedRewardSchema,
    PercentageEstimatedRewardSchema,
    TieredEstimatedRewardSchema,
]);
export type EstimatedReward = Static<typeof EstimatedRewardSchema>;

/** `referrer`/`referee` next to it are already boosted; `regular` holds them as the brand pays them. */
const EstimatedRewardPromotionSchema = t.Object({
    ...RewardPromotionSchema.properties,
    regular: t.Object({
        referrer: t.Optional(EstimatedRewardSchema),
        referee: t.Optional(EstimatedRewardSchema),
    }),
});

/** Rewards of plan steps `from` to `to`; an amount step's percentage comes as its fixed amount. */
const SubscriptionStepRewardsSchema = t.Object({
    from: t.Number(),
    to: t.Number(),
    referrer: t.Optional(EstimatedRewardSchema),
    referee: t.Optional(EstimatedRewardSchema),
});

// A subscription campaign's rewards by step range, step 1 being the first
// payment. On the item, `referrer` and `referee` stay the first payment, which
// is what a client unaware of subscriptions reads.
const SubscriptionEstimatedRewardsSchema = t.Object({
    steps: t.Array(SubscriptionStepRewardsSchema),
    stepBy: t.Optional(SubscriptionStepBySchema),
});
export type SubscriptionEstimatedRewards = Static<
    typeof SubscriptionEstimatedRewardsSchema
>;

const EstimatedRewardItemSchema = t.Object({
    token: t.Optional(t.Address()),
    campaignId: t.String(),
    name: t.String(),
    interactionTypeKey: t.String(),
    referrer: t.Optional(EstimatedRewardSchema),
    referee: t.Optional(EstimatedRewardSchema),
    conditions: RuleConditionsSchema,
    productScope: t.Optional(RuleConditionsSchema),
    defaultLockupSeconds: t.Optional(t.Number()),
    pendingRewardExpirationDays: t.Optional(t.Number()),
    maxRewardsPerUser: t.Optional(t.Number()),
    merchantMaxRewardsPerUser: t.Optional(t.Number()),
    expiresAt: t.Optional(t.Union([t.String(), t.Null()])),
    promotion: t.Optional(EstimatedRewardPromotionSchema),
    subscription: t.Optional(SubscriptionEstimatedRewardsSchema),
});
export type EstimatedRewardItem = Omit<
    Static<typeof EstimatedRewardItemSchema>,
    "conditions" | "productScope"
> & { conditions: RuleConditions; productScope?: RuleConditions };

// Mirrors `ProductDetails` (sdk/core/src/types/product.ts) field-for-field: the set of
// purchase line-item fields a campaign's `productScope` can target. Every field is
// optional on both sides of the wire — a caller supplies whatever it knows.
const ProductDetailsSchema = t.Object({
    productId: t.Optional(t.String()),
    sku: t.Optional(t.String()),
    name: t.Optional(t.String()),
    quantity: t.Optional(t.Number()),
    unitPrice: t.Optional(t.Number()),
    totalPrice: t.Optional(t.Number()),
});

// Mirrors `BestReward` (sdk/core/src/rewards/select.ts); `bestRewardParity.ts` keeps the keys in step.
export const BestRewardSchema = t.Object({
    formatted: t.String(),
    payoutType: t.Union([
        FixedEstimatedRewardSchema.properties.payoutType,
        PercentageEstimatedRewardSchema.properties.payoutType,
        TieredEstimatedRewardSchema.properties.payoutType,
    ]),
    minPurchaseAmount: t.Optional(t.String()),
    lockupDurationDays: t.Optional(t.Number()),
    referrerReward: t.Optional(EstimatedRewardSchema),
    refereeReward: t.Optional(EstimatedRewardSchema),
    subscription: t.Optional(SubscriptionEstimatedRewardsSchema),
    // `formatted` is a plan ceiling: surfaces word it "up to".
    upTo: t.Optional(t.Boolean()),
    // `formatted` is a plan floor, more follows: surfaces word it "from".
    from: t.Optional(t.Boolean()),
    minPurchaseValue: t.Optional(t.Number()),
    // The gate, not the reward's basis — a product-gated campaign can still pay a
    // percentage of the whole basket. See `BestReward.isProductScoped` in sdk/core.
    isProductScoped: t.Boolean(),
    // The subset of the caller's `products` that matched the winning campaign's scope.
    // Absent for an unscoped winner or when the caller supplied no products.
    matchedProducts: t.Optional(t.Array(ProductDetailsSchema)),
    promotion: t.Optional(EstimatedRewardPromotionSchema),
    regularFormatted: t.Optional(t.String()),
});

export type BestRewardWire = Static<typeof BestRewardSchema>;

export const EstimatedRewardsResultSchema = t.Object({
    rewards: t.Array(EstimatedRewardItemSchema),
    // Absent means "nothing worth showing", not an error — an unknown
    // merchantId also yields `{ rewards: [] }` here rather than a 404.
    best: t.Optional(BestRewardSchema),
});
export type EstimatedRewardsResult = Static<
    typeof EstimatedRewardsResultSchema
>;

export const CampaignResponseSchema = t.Object({
    id: t.String(),
    merchantId: t.String(),
    name: t.String(),
    status: CampaignStatusSchema,
    priority: t.Number(),
    rule: CampaignRuleDefinitionSchema,
    metadata: t.Union([CampaignMetadataSchema, t.Null()]),
    budgetConfig: t.Union([BudgetConfigSchema, t.Null()]),
    budgetUsed: t.Union([BudgetUsedSchema, t.Null()]),
    bankDistributionStatus: t.Union([DistributionStatusSchema, t.Null()]),
    expiresAt: t.Union([t.String(), t.Null()]),
    publishedAt: t.Union([t.String(), t.Null()]),
    createdAt: t.String(),
    updatedAt: t.String(),
});
export type CampaignResponse = Omit<
    Static<typeof CampaignResponseSchema>,
    "rule"
> & { rule: CampaignRuleDefinition };
