import type { Address } from "viem";
import type { AssetType, RecipientType } from "../../rewards/schemas";

export type {
    BudgetConfig,
    CampaignMetadata,
    CampaignRuleDefinition,
    CampaignTrigger,
    ConditionGroup,
    ConditionOperator,
    FixedRewardDefinition,
    PercentageRewardDefinition,
    RewardChaining,
    RewardDefinition,
    RuleCondition,
    RuleConditions,
    SubscriptionRule,
    SubscriptionStepBy,
    TieredRewardDefinition,
} from "../schemas";

type BudgetUsedItem = {
    resetAt?: string;
    used: number;
};

export type BudgetUsed = Record<string, BudgetUsedItem>;

export type PurchaseItem = {
    productId?: string;
    name?: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    category?: string;
    sku?: string;
};

/** A counted subscription checkout: the first cycle of a plan. */
type PurchaseSubscriptionContext = {
    kind: "checkout";
    cyclesCovered: number;
    /** What one billing cycle paid, the basis every plan step is priced on. */
    cycleAmount: number;
};

export type PurchaseContext = {
    orderId: string;
    /**
     * Order total in `currency` units — raw fiat, never FX-normalized.
     * Percentage and tiered (`tierField: purchase.amount`) rewards convert
     * it into reward-token units at evaluation time; plain rule conditions
     * compare it as-is and are therefore order-currency-relative.
     */
    amount: number;
    currency: string;
    items: PurchaseItem[];
    isFirstPurchase?: boolean;
    discountCodes?: string[];
    shippingCost?: number;
    taxAmount?: number;
    /**
     * Sum of `totalPrice` over the `productScope`-matched items (same
     * `currency` as `amount`). Only set when the evaluated rule is scoped.
     */
    matchedAmount?: number;
    /** Sum of `quantity` over the `productScope`-matched items. */
    matchedQuantity?: number;
    /** The order belongs to a subscription, checkout or renewal. */
    isSubscription?: boolean;
    /** Set on a counted subscription checkout, the only order a subscription campaign matches. */
    subscription?: PurchaseSubscriptionContext;
};

type AttributionContext = {
    referrerIdentityGroupId: string | null;
};

type UserRewardHistory = {
    campaignRewardCount?: number;
    campaignRewardAmount?: number;
    merchantRewardCount?: number;
    merchantRewardAmount?: number;
};

type UserContext = {
    identityGroupId: string;
    walletAddress: Address | null;
    countryCode?: string;
    isNew?: boolean;
    totalPurchases?: number;
    totalSpend?: number;
    rewards?: UserRewardHistory;
};

export type TimeContext = {
    dayOfWeek: number;
    hourOfDay: number;
    date: string;
    timestamp: number;
};

export type CustomInteractionContext = {
    customType: string;
    data: Record<string, unknown>;
};

export type GameRuleContext = {
    id: string;
    newcomer: boolean;
};

export type RuleContext = {
    purchase?: PurchaseContext;
    attribution?: AttributionContext;
    user: UserContext;
    time: TimeContext;
    custom?: CustomInteractionContext;
    game?: GameRuleContext;
};

export type CalculatedReward = {
    recipient: RecipientType;
    recipientIdentityGroupId: string;
    type: AssetType;
    amount: number;
    token: Address | null;
    campaignRuleId: string;
    description?: string;
    chainDepth?: number;
    expirationDays?: number;
    /** Seconds the reward stays locked before settlement. 0/undefined = no lockup. */
    lockupSeconds?: number;
    /** Copied from the rule's `holdUntilReleased`. */
    held?: boolean;
    /** Step of a subscription plan this reward pays for. */
    planStep?: number;
};

export type EvaluationResult = {
    rewards: CalculatedReward[];
    budgetExceeded: boolean;
    skippedCampaigns: string[];
    /**
     * Campaigns whose order-level conditions matched but whose product scope
     * selected no line item. Distinguishes a mis-scoped campaign (wrong SKU,
     * wrong casing, plugin sending none) from "no eligible purchase".
     */
    scopeMatchedNoItemCampaigns: string[];
    errors: {
        campaignRuleId: string;
        error: string;
    }[];
    /**
     * True when a matched percentage or tiered reward could not convert the
     * purchase amount into token units (no FX rate for the purchase currency,
     * or token price unavailable). The orchestrator leaves the interaction
     * unprocessed so the next cron run retries it; nothing is persisted.
     */
    deferForUnpriceableReward: boolean;
    /** Why pricing failed — logged by the orchestrator, not persisted. */
    deferReason?: string;
};

export type BudgetConsumptionResult = {
    success: boolean;
    remaining?: Record<string, number>;
    exceededBudget?: string;
    reason?: "budget_exceeded" | "campaign_not_found";
};

export type ReferralChainMember = {
    identityGroupId: string;
    depth: number;
};

export type ReferralChainFetcher = (params: {
    merchantId: string;
    identityGroupId: string;
    maxDepth: number;
}) => Promise<ReferralChainMember[]>;

/** Narrows a campaign's calculated rewards before its budget is consumed. */
export type RewardsFilter = (
    rewards: CalculatedReward[]
) => CalculatedReward[] | Promise<CalculatedReward[]>;
