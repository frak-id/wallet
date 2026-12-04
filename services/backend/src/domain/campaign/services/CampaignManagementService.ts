import { log } from "@backend-infrastructure";
import { HttpError } from "@backend-utils";
import {
    ARRAY_OPERATORS,
    NEGATIVE_OPERATORS,
    SCALAR_OPERATORS,
    STRING_OPERATORS,
} from "@frak-labs/core-sdk/rewards";
import type { Address } from "viem";
import type { CampaignRuleInsert, CampaignRuleSelect } from "../db/schema";
import type { CampaignRuleRepository } from "../repositories/CampaignRuleRepository";
import type { CampaignStatus } from "../schemas";
import type {
    BudgetConfig,
    CampaignRuleDefinition,
    ConditionGroup,
    PercentageRewardDefinition,
    RuleCondition,
    RuleConditions,
    TieredRewardDefinition,
} from "../types";
import { compareValues, isConditionGroup } from "./RuleConditionEvaluator";
import {
    hasUncappedPlanSteps,
    validateSubscriptionBudget,
    validateSubscriptionRule,
} from "./subscriptionRuleValidation";

// Item shape is a small closed set, so productScope gets an exact-match field
// allowlist. Order-level `conditions` are deliberately NOT validated this way:
// RuleContext is open-ended and pre-dates this feature.
const PRODUCT_SCOPE_FIELDS = new Set([
    "productId",
    "name",
    "sku",
    "quantity",
    "unitPrice",
    "totalPrice",
]);

// Guards against pathologically deep/large nested ConditionGroups.
const PRODUCT_SCOPE_MAX_DEPTH = 5;
const PRODUCT_SCOPE_MAX_NODES = 50;

// Tier fields derived from the matched item set — meaningless without a
// productScope on the rule.
const PRODUCT_SCOPE_TIER_FIELDS = new Set([
    "purchase.matchedAmount",
    "purchase.matchedQuantity",
]);

// A negated predicate selects the complement set, which matches almost any
// cart — so a reward without a matched-items basis would pay in full on nearly
// every purchase. Negation is only allowed when every reward reflects the
// exclusion in its basis. Any `logic: "none"` group counts as negative.
function hasNegativePredicate(node: RuleCondition | ConditionGroup): boolean {
    if (isConditionGroup(node)) {
        if (node.logic === "none") return true;
        return node.conditions.some(hasNegativePredicate);
    }
    return NEGATIVE_OPERATORS.has(node.operator);
}

function productScopeHasNegation(productScope: RuleConditions): boolean {
    const nodes = Array.isArray(productScope) ? productScope : [productScope];
    return nodes.some(hasNegativePredicate);
}

function isMatchedBasisReward(
    reward: CampaignRuleDefinition["rewards"][0]
): boolean {
    switch (reward.amountType) {
        case "percentage":
            return reward.percentOf === "matched_items_amount";
        case "tiered":
            return PRODUCT_SCOPE_TIER_FIELDS.has(reward.tierField);
        default:
            return false;
    }
}

function validateProductScopeNode(
    node: RuleCondition | ConditionGroup,
    depth: number,
    nodeCounter: { count: number }
): string | null {
    nodeCounter.count++;
    if (nodeCounter.count > PRODUCT_SCOPE_MAX_NODES) {
        return "productScope has too many conditions (max 50)";
    }
    if (depth > PRODUCT_SCOPE_MAX_DEPTH) {
        return "productScope is nested too deeply (max depth 5)";
    }

    if (isConditionGroup(node)) {
        // An empty group matches every item, so it silently widens the scope to
        // "everything" while still reading as scoped.
        if (node.conditions.length === 0) {
            return `productScope group '${node.logic}' cannot be empty`;
        }
        for (const child of node.conditions) {
            const error = validateProductScopeNode(
                child,
                depth + 1,
                nodeCounter
            );
            if (error) return error;
        }
        return null;
    }

    return validateProductScopeCondition(node);
}

// Ordering is decided by the evaluator's own comparison, so a bound pair this
// accepts is one `between` can actually match. Equal bounds mean "exactly N",
// which the evaluator matches inclusively.
function isBoundOrdered(from: unknown, to: unknown): boolean {
    const cmp = compareValues(from, to);
    return cmp !== undefined && cmp <= 0;
}

function validateBetweenBounds(
    value: RuleCondition["value"],
    valueTo: RuleCondition["valueTo"]
): string | null {
    if (valueTo === undefined || valueTo === null) {
        return "productScope 'between' requires a non-null valueTo";
    }
    if (Array.isArray(valueTo)) {
        return "productScope operator 'between' cannot use an array valueTo";
    }
    if (value === null) {
        return "productScope 'between' requires a non-null value";
    }
    if (!isBoundOrdered(value, valueTo)) {
        return "productScope 'between' requires valueTo not less than value";
    }
    return null;
}

function validateProductScopeCondition(
    condition: RuleCondition
): string | null {
    if (!PRODUCT_SCOPE_FIELDS.has(condition.field)) {
        return `productScope field '${condition.field}' is not allowed`;
    }

    const { operator, value } = condition;
    const isArrayValue = Array.isArray(value);

    if (ARRAY_OPERATORS.has(operator)) {
        if (!isArrayValue) {
            return `productScope operator '${operator}' requires an array value`;
        }
        if (value.length === 0) {
            return `productScope operator '${operator}' cannot use an empty array`;
        }
        return null;
    }

    if (SCALAR_OPERATORS.has(operator) && isArrayValue) {
        return `productScope operator '${operator}' cannot use an array value`;
    }

    if (STRING_OPERATORS.has(operator) && typeof value !== "string") {
        return `productScope operator '${operator}' requires a string value`;
    }

    if (operator === "between") {
        return validateBetweenBounds(value, condition.valueTo);
    }

    return null;
}

function validatePercentageReward(
    reward: PercentageRewardDefinition,
    rule: CampaignRuleDefinition
): string | null {
    if (
        typeof reward.percent !== "number" ||
        reward.percent <= 0 ||
        reward.percent > 100
    ) {
        return "Percentage reward must have percent between 0 and 100";
    }
    if (reward.percentOf === "matched_items_amount" && !rule.productScope) {
        return "percentOf matched_items_amount requires a productScope";
    }
    // A non-positive cap clamps every match to <= 0, which the calculator then
    // rejects as "zero or negative" on every purchase.
    if (reward.maxAmount !== undefined && reward.maxAmount <= 0) {
        return "Percentage reward maxAmount must be positive";
    }
    if (
        reward.minAmount !== undefined &&
        reward.maxAmount !== undefined &&
        reward.minAmount > reward.maxAmount
    ) {
        return "Percentage reward minAmount cannot exceed maxAmount";
    }
    return null;
}

function validateProductScope(productScope: RuleConditions): string | null {
    const nodeCounter = { count: 0 };
    const nodes = Array.isArray(productScope) ? productScope : [productScope];
    if (nodes.length === 0) {
        return "productScope cannot be empty; omit it to target all products";
    }
    for (const node of nodes) {
        const error = validateProductScopeNode(node, 1, nodeCounter);
        if (error) return error;
    }
    return null;
}

// The business app encodes a campaign start as a `time.timestamp >= <unix s>`
// top-level rule condition (mirrors `extractStartDate` in the SDK). It is the
// only part of the ruleset that carries a date; the end date lives in the
// `expiresAt` column, never in the rule.
const START_DATE_FIELD = "time.timestamp";

function isStartDateCondition(node: RuleCondition | ConditionGroup): boolean {
    return (
        !("logic" in node) &&
        node.field === START_DATE_FIELD &&
        (node.operator === "gte" || node.operator === "gt")
    );
}

// Read the current start gate (unix seconds) from a rule, if any. Mirrors the
// SDK's `extractStartDate`: takes the earliest of the top-level gates.
function currentStartUnix(rule: CampaignRuleDefinition): number | undefined {
    const nodes = Array.isArray(rule.conditions)
        ? rule.conditions
        : rule.conditions.conditions;
    const values = nodes
        .filter(isStartDateCondition)
        .map((node) => (node as RuleCondition).value)
        .filter((value): value is number => typeof value === "number");
    return values.length > 0 ? Math.min(...values) : undefined;
}

// Drop any current top-level `time.timestamp` gate and, when a date is given,
// append a fresh `>=` condition (unix seconds). Every other condition is left
// untouched, which is what makes this safe on published campaigns where the
// full rule is otherwise locked. Generic so the flat-array branch keeps its
// narrow `RuleCondition[]` type.
function withStartGate<T extends RuleCondition | ConditionGroup>(
    nodes: T[],
    gate: RuleCondition | null
): (T | RuleCondition)[] {
    const filtered = nodes.filter((c) => !isStartDateCondition(c));
    return gate ? [...filtered, gate] : filtered;
}

function applyStartDate(
    rule: CampaignRuleDefinition,
    startDate: Date | null
): CampaignRuleDefinition {
    const nextCondition: RuleCondition | null = startDate
        ? {
              field: START_DATE_FIELD,
              operator: "gte",
              value: Math.floor(startDate.getTime() / 1000),
          }
        : null;

    const { conditions } = rule;
    if (Array.isArray(conditions)) {
        return {
            ...rule,
            conditions: withStartGate(conditions, nextCondition),
        };
    }
    return {
        ...rule,
        conditions: {
            ...conditions,
            conditions: withStartGate(conditions.conditions, nextCondition),
        },
    };
}

type CampaignCreateInput = {
    merchantId: string;
    name: string;
    rule: CampaignRuleDefinition;
    metadata?: Record<string, unknown>;
    budgetConfig?: BudgetConfig;
    expiresAt?: Date;
    priority?: number;
};

type CampaignUpdateInput = {
    name?: string;
    rule?: CampaignRuleDefinition;
    metadata?: Record<string, unknown>;
    budgetConfig?: BudgetConfig;
    expiresAt?: Date | null;
    priority?: number;
    // Scoped start-date edit. Unlike `rule`, this is permitted on published
    // campaigns: `null` clears the start gate, a Date sets/moves it, and
    // `undefined` leaves it unchanged.
    startDate?: Date | null;
};

type StatusTransition = {
    from: CampaignStatus[];
    to: CampaignStatus;
};

const VALID_TRANSITIONS = {
    publish: { from: ["draft"], to: "active" },
    pause: { from: ["active"], to: "paused" },
    resume: { from: ["paused"], to: "active" },
    archive: { from: ["draft", "active", "paused"], to: "archived" },
} satisfies Record<string, StatusTransition>;

export class CampaignManagementService {
    constructor(
        private readonly campaignRuleRepository: CampaignRuleRepository
    ) {}

    async create(input: CampaignCreateInput): Promise<CampaignRuleSelect> {
        return this.campaignRuleRepository.create({
            merchantId: input.merchantId,
            name: input.name,
            rule: input.rule,
            metadata: input.metadata,
            budgetConfig: input.budgetConfig,
            expiresAt: input.expiresAt,
            priority: input.priority ?? 0,
            status: "draft",
        });
    }

    async update(
        campaignId: string,
        input: CampaignUpdateInput,
        merchantToken?: Address
    ): Promise<CampaignRuleSelect> {
        const campaign = await this.campaignRuleRepository.findById(campaignId);
        if (!campaign) {
            throw HttpError.notFound(
                "CAMPAIGN_NOT_FOUND",
                "Campaign not found"
            );
        }

        if (campaign.status === "archived") {
            throw HttpError.conflict(
                "CAMPAIGN_ARCHIVED",
                "Cannot edit archived campaigns"
            );
        }

        const isDraft = campaign.status === "draft";

        if (!isDraft && input.rule) {
            throw HttpError.badRequest(
                "RULE_LOCKED",
                "Cannot modify rule definition after publishing. Only name, budget, and expiration can be changed."
            );
        }

        if (input.rule) {
            const validationError = this.validateRuleDefinition(input.rule, {
                requireRewards: false,
                merchantToken,
            });
            if (validationError) {
                throw HttpError.badRequest("INVALID_RULE", validationError);
            }
        }

        this.assertPublishedBudgetHoldsPlan(campaign, input.budgetConfig);

        const allowedUpdates: Partial<CampaignRuleInsert> = {};

        allowedUpdates.name = input.name;
        allowedUpdates.budgetConfig = input.budgetConfig;
        allowedUpdates.expiresAt = input.expiresAt;

        if (isDraft) {
            allowedUpdates.rule = input.rule;
            allowedUpdates.metadata = input.metadata;
            allowedUpdates.priority = input.priority;
        }

        // Scoped start-date edit, allowed on published campaigns too. A full
        // `rule` payload (draft path) already carries its own start gate, so
        // only apply this when no full rule was supplied to avoid clobbering it.
        if (input.startDate !== undefined && input.rule === undefined) {
            if (!isDraft) {
                this.assertStartDateMovesForward(campaign, input.startDate);
            }
            allowedUpdates.rule = applyStartDate(
                campaign.rule,
                input.startDate
            );
        }

        const cleanUpdates = Object.fromEntries(
            Object.entries(allowedUpdates).filter(([_, v]) => v !== undefined)
        ) as Parameters<typeof this.campaignRuleRepository.update>[1];

        if (Object.keys(cleanUpdates).length === 0) {
            return campaign;
        }

        // Re-checks the status atomically (TOCTOU guard, same pattern as
        // transitionStatus); 0 rows means a concurrent change invalidated it.
        const updated = await this.campaignRuleRepository.update(
            campaignId,
            cleanUpdates,
            [campaign.status]
        );

        if (!updated) {
            throw HttpError.conflict(
                "CONCURRENT_MODIFICATION",
                "Campaign status changed while updating, please retry"
            );
        }

        return updated;
    }

    // On a published campaign the start date may only move forward: pulling it
    // earlier (or clearing it) would retroactively widen the window and match
    // purchases that happened before the campaign was ever meant to run.
    private assertStartDateMovesForward(
        campaign: CampaignRuleSelect,
        startDate: Date | null
    ): void {
        const currentGate = currentStartUnix(campaign.rule);

        if (startDate === null) {
            // Clearing an explicit gate drops the start back to publish time.
            if (currentGate !== undefined) {
                throw HttpError.badRequest(
                    "START_DATE_BACKWARD",
                    "Start date can only be moved forward on a published campaign"
                );
            }
            return;
        }

        const publishedUnix = campaign.publishedAt
            ? Math.floor(campaign.publishedAt.getTime() / 1000)
            : undefined;
        // Floor is the current gate when set, otherwise when it went live.
        const floor = currentGate ?? publishedUnix ?? 0;
        const next = Math.floor(startDate.getTime() / 1000);
        if (next < floor) {
            throw HttpError.badRequest(
                "START_DATE_BACKWARD",
                "Start date can only be moved forward on a published campaign"
            );
        }
    }

    async publish(
        campaignId: string,
        merchantToken?: Address
    ): Promise<CampaignRuleSelect> {
        return this.transitionStatus(campaignId, "publish", merchantToken);
    }

    async pause(campaignId: string): Promise<CampaignRuleSelect> {
        return this.transitionStatus(campaignId, "pause");
    }

    async resume(campaignId: string): Promise<CampaignRuleSelect> {
        return this.transitionStatus(campaignId, "resume");
    }

    async archive(campaignId: string): Promise<CampaignRuleSelect> {
        return this.transitionStatus(campaignId, "archive");
    }

    async delete(campaignId: string): Promise<void> {
        const campaign = await this.campaignRuleRepository.findById(campaignId);
        if (!campaign) {
            throw HttpError.notFound(
                "CAMPAIGN_NOT_FOUND",
                "Campaign not found"
            );
        }

        if (campaign.status !== "draft") {
            throw HttpError.conflict(
                "NOT_DRAFT",
                "Only draft campaigns can be deleted. Use archive for published campaigns."
            );
        }

        // The DELETE re-checks `status = 'draft'` atomically (TOCTOU guard):
        // 0 rows means a concurrent publish/transition or delete won the race.
        const deleted = await this.campaignRuleRepository.delete(campaignId);
        if (!deleted) {
            throw HttpError.conflict(
                "NOT_DRAFT",
                "Only draft campaigns can be deleted. Use archive for published campaigns."
            );
        }
    }

    async getById(campaignId: string): Promise<CampaignRuleSelect | null> {
        return this.campaignRuleRepository.findById(campaignId);
    }

    async getByMerchant(
        merchantId: string,
        statusFilter?: CampaignStatus[]
    ): Promise<CampaignRuleSelect[]> {
        if (statusFilter && statusFilter.length > 0) {
            return this.campaignRuleRepository.findByMerchantAndStatus(
                merchantId,
                statusFilter
            );
        }
        return this.campaignRuleRepository.findByMerchant(merchantId);
    }

    private async transitionStatus(
        campaignId: string,
        action: keyof typeof VALID_TRANSITIONS,
        merchantToken?: Address
    ): Promise<CampaignRuleSelect> {
        const campaign = await this.campaignRuleRepository.findById(campaignId);
        if (!campaign) {
            throw HttpError.notFound(
                "CAMPAIGN_NOT_FOUND",
                "Campaign not found"
            );
        }

        const transition: StatusTransition = VALID_TRANSITIONS[action];

        if (!transition.from.includes(campaign.status)) {
            throw HttpError.conflict(
                "INVALID_TRANSITION",
                `Cannot ${action} campaign with status '${campaign.status}'. Valid from statuses: ${transition.from.join(", ")}`
            );
        }

        if (action === "publish") {
            const publishError = this.validateForPublish(campaign);
            if (publishError) {
                throw HttpError.badRequest("PUBLISH_INVALID", publishError);
            }
            const ruleError = this.validateRuleDefinition(campaign.rule, {
                requireRewards: true,
                merchantToken,
            });
            if (ruleError) {
                throw HttpError.badRequest("INVALID_RULE", ruleError);
            }
        }

        let updated: CampaignRuleSelect | null = null;

        switch (action) {
            case "publish":
                updated = await this.campaignRuleRepository.publish(campaignId);
                break;
            case "pause":
                updated = await this.campaignRuleRepository.pause(campaignId);
                break;
            case "resume":
                updated = await this.campaignRuleRepository.resume(campaignId);
                break;
            case "archive":
                updated = await this.campaignRuleRepository.archive(campaignId);
                break;
        }

        if (!updated) {
            // The guarded UPDATE affected zero rows: a concurrent transition
            // changed the status between the pre-read check and this write.
            throw HttpError.conflict(
                "INVALID_TRANSITION",
                `Cannot ${action} campaign: status changed concurrently. Valid from statuses: ${transition.from.join(", ")}`
            );
        }

        return updated;
    }

    // `requireRewards` is false on a draft save: the wizard authors the product
    // scope (step 4) before any reward exists (step 5), and dropping the whole
    // rule until then loses the scope. Publish always requires one.
    private validateRuleDefinition(
        rule: CampaignRuleDefinition,
        {
            requireRewards,
            merchantToken,
        }: { requireRewards: boolean; merchantToken?: Address }
    ): string | null {
        if (!rule.trigger) {
            return "Rule must have a trigger";
        }

        const rewards = rule.rewards ?? [];
        if (requireRewards && rewards.length === 0) {
            return "Rule must have at least one reward";
        }

        const subscriptionError = validateSubscriptionRule(rule, merchantToken);
        if (subscriptionError) return subscriptionError;

        const scopeRuleError = this.validateScopeRule(rule);
        if (scopeRuleError) return scopeRuleError;

        for (const reward of rewards) {
            const error = this.validateReward(reward, rule);
            if (error) return error;
        }

        return null;
    }

    // A draft's budget is checked when it publishes.
    private assertPublishedBudgetHoldsPlan(
        campaign: CampaignRuleSelect,
        budgetConfig: BudgetConfig | undefined
    ): void {
        if (campaign.status === "draft" || !budgetConfig) return;
        const error = validateSubscriptionBudget(campaign.rule, budgetConfig);
        if (error) throw HttpError.badRequest("INVALID_BUDGET", error);
        this.warnUncappedPlan(campaign);
    }

    /** Publishing stays allowed: the budget cannot be checked against steps without a cap, so a plan may fail to start. */
    private warnUncappedPlan(campaign: CampaignRuleSelect): void {
        if (!hasUncappedPlanSteps(campaign.rule)) return;
        log.warn(
            { campaignId: campaign.id },
            "Subscription campaign has percentage steps without maxAmount: its budget is not checked up front"
        );
    }

    private validateScopeRule(rule: CampaignRuleDefinition): string | null {
        const { productScope } = rule;
        if (productScope === undefined) return null;

        if (rule.trigger !== "purchase") {
            return "productScope is only valid on the purchase trigger";
        }
        const scopeError = validateProductScope(productScope);
        if (scopeError) return scopeError;

        if (!productScopeHasNegation(productScope)) return null;
        if (rule.subscription) {
            return "Subscription campaigns cannot use a negative product scope: a plan is priced on one cycle payment, not on matched items";
        }
        return (rule.rewards ?? []).every(isMatchedBasisReward)
            ? null
            : "productScope with a negative predicate (neq, not_in, not_exists, logic 'none') requires every reward to use a matched-items basis (percentOf matched_items_amount, or tierField purchase.matchedAmount/purchase.matchedQuantity); to gate a flat reward on product presence, express the scope positively (eq, in, contains)";
    }

    private validateReward(
        reward: CampaignRuleDefinition["rewards"][0],
        rule: CampaignRuleDefinition
    ): string | null {
        if (!reward.recipient) return "Each reward must have a recipient";
        if (!reward.type) return "Each reward must have a type";
        if (!reward.amountType) return "Each reward must have an amount type";

        return this.validateRewardAmount(reward, rule);
    }

    private validateRewardAmount(
        reward: CampaignRuleDefinition["rewards"][0],
        rule: CampaignRuleDefinition
    ): string | null {
        switch (reward.amountType) {
            case "fixed":
                if (typeof reward.amount !== "number" || reward.amount <= 0) {
                    return "Fixed reward must have a positive amount";
                }
                break;
            case "percentage":
                return validatePercentageReward(reward, rule);
            case "tiered":
                if (!reward.tiers || reward.tiers.length === 0) {
                    return "Tiered reward must have at least one tier";
                }
                if (
                    PRODUCT_SCOPE_TIER_FIELDS.has(reward.tierField) &&
                    !rule.productScope
                ) {
                    return `tierField ${reward.tierField} requires a productScope`;
                }
                return this.validateTiers(reward);
        }
        return null;
    }

    private validateTiers(reward: TieredRewardDefinition): string | null {
        for (const tier of reward.tiers) {
            const error = this.validateSingleTier(tier, reward.tierField);
            if (error) return error;
        }
        return this.validateTierRanges(reward.tiers);
    }

    private validateSingleTier(
        tier: TieredRewardDefinition["tiers"][0],
        tierField: string
    ): string | null {
        const hasAmount = "amount" in tier;
        const hasPercent = "percent" in tier;
        if (hasAmount === hasPercent) {
            return "Each tier must have exactly one of amount or percent";
        }
        if (hasAmount && tier.amount <= 0) {
            return "Tier amount must be positive";
        }
        if (hasPercent && (tier.percent <= 0 || tier.percent > 100)) {
            return "Tier percent must be between 0 and 100";
        }
        if (
            hasPercent &&
            tierField !== "purchase.amount" &&
            tierField !== "purchase.matchedAmount"
        ) {
            return "Percent tiers require tierField purchase.amount or purchase.matchedAmount";
        }
        if (tier.maxValue !== undefined && tier.minValue >= tier.maxValue) {
            return "Tier minValue must be lower than maxValue";
        }
        return null;
    }

    // Touching boundaries ({0-100}, {100-∞}) are fine — runtime matching
    // sorts by minValue desc, so the upper tier deterministically wins.
    private validateTierRanges(
        tiers: TieredRewardDefinition["tiers"]
    ): string | null {
        const sorted = [...tiers].sort((a, b) => a.minValue - b.minValue);
        for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1];
            if (
                prev.maxValue === undefined ||
                prev.maxValue > sorted[i].minValue
            ) {
                return "Tier ranges must not overlap";
            }
        }
        return null;
    }

    private validateForPublish(campaign: CampaignRuleSelect): string | null {
        if (!campaign.budgetConfig || campaign.budgetConfig.length === 0) {
            return "Campaign must have a budget configuration before publishing";
        }

        const error = validateSubscriptionBudget(
            campaign.rule,
            campaign.budgetConfig
        );
        if (!error) this.warnUncappedPlan(campaign);
        return error;
    }
}
