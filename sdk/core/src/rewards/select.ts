import type { InteractionTypeKey } from "../constants/interactionTypes";
import type {
    Currency,
    EstimatedReward,
    MerchantReward,
    ProductDetails,
    RewardKind,
    RewardPromotion,
    SubscriptionRewards,
    TokenAmountType,
} from "../types";
import { formatAmount } from "../utils/format/formatAmount";
import type { RewardAmountParts } from "../utils/format/formatAmountParts";
import { getCurrencyAmountKey } from "../utils/format/getCurrencyAmountKey";
import { getSupportedCurrency } from "../utils/format/getSupportedCurrency";
import {
    excludesSubscriptionOrders,
    extractMinPurchaseAmount,
    extractStartDate,
} from "./conditions";
import {
    formatEstimatedRewardParts,
    formatRewardOrHide,
    printsAsZeroMoney,
} from "./format";
import { matchesProductScope } from "./matchesProductScope";
import {
    formatSubscriptionReward,
    getLeadingReward,
    getSubscriptionRank,
} from "./subscription";
import { getRewardRank } from "./value";

/** Reward side a surface cares about: `referrer` (sharer) or `referee`. */
export type RewardAudience = "referrer" | "referee";

export type DisplayCampaign = {
    campaign: MerchantReward;
    status: "live" | "upcoming";
    startsAt?: Date;
    /** Products matching the campaign's `productScope`, when it has one. */
    matchedProducts?: ProductDetails[];
};

export type SelectDisplayCampaignOptions = {
    /** Reference "now" for expiry / start gating; defaults to the current time. */
    now?: Date;
    /** Currency the ranking is expressed in; defaults to EUR. */
    currency?: Currency;
    /** When set, only campaigns triggered by this interaction are considered. */
    targetInteraction?: InteractionTypeKey;
    /** Reward side to rank campaigns by; defaults to `"referrer"`. */
    audience?: RewardAudience;
    /** Products in view; advisory — campaigns matching one rank first. */
    products?: ProductDetails[];
    /**
     * Kind of order behind the surface: `"purchase"` drops subscription
     * campaigns, `"subscription"` prefers them over the purchase campaigns a
     * subscription checkout also earns. Unset considers every campaign.
     */
    rewardKind?: RewardKind;
};

function isExpired(campaign: MerchantReward, nowMs: number): boolean {
    return (
        campaign.expiresAt != null &&
        new Date(campaign.expiresAt).getTime() <= nowMs
    );
}

function hasStarted(campaign: MerchantReward, nowMs: number): boolean {
    const startsAt = extractStartDate(campaign.conditions);
    return startsAt == null || startsAt.getTime() <= nowMs;
}

function audienceReward(campaign: MerchantReward, audience: RewardAudience) {
    return audience === "referee" ? campaign.referee : campaign.referrer;
}

function campaignRank(
    campaign: MerchantReward,
    key: keyof TokenAmountType,
    audience: RewardAudience
): number {
    if (campaign.subscription) {
        return getSubscriptionRank(campaign.subscription, audience, key);
    }
    const reward = audienceReward(campaign, audience);
    return reward ? getRewardRank(reward, key) : 0;
}

function canEarnOnOrderOfKind(
    campaign: MerchantReward,
    kind: RewardKind | undefined
): boolean {
    if (kind === "purchase") return campaign.subscription === undefined;
    if (kind === "subscription") {
        return (
            campaign.interactionTypeKey !== "purchase" ||
            campaign.subscription !== undefined ||
            !excludesSubscriptionOrders(campaign.conditions)
        );
    }
    return true;
}

function matchedProductsFor(
    campaign: MerchantReward,
    products: ProductDetails[] | undefined
): ProductDetails[] | undefined {
    if (!products || products.length === 0) return undefined;
    if (!campaign.productScope) return undefined;
    const matched = products.filter((product) =>
        matchesProductScope(campaign.productScope, product)
    );
    return matched.length > 0 ? matched : undefined;
}

/** Any-match, like the backend: it pays out when any line item matches. */
function matchesProduct(
    campaign: MerchantReward,
    products: ProductDetails[] | undefined
): boolean {
    if (!products || products.length === 0) return true;
    if (!campaign.productScope) return true;
    return products.some((product) =>
        matchesProductScope(campaign.productScope, product)
    );
}

/** The campaign the product match or the reward kind settles on, if either does. */
function preferredByContext(
    a: MerchantReward,
    b: MerchantReward,
    options: SelectDisplayCampaignOptions
): MerchantReward | undefined {
    const aMatches = matchesProduct(a, options.products);
    const bMatches = matchesProduct(b, options.products);
    if (aMatches !== bMatches) return aMatches ? a : b;
    if (options.rewardKind === "subscription") {
        const audience = options.audience ?? "referrer";
        const aIsPlan = paysAsPlan(a, audience);
        if (aIsPlan !== paysAsPlan(b, audience)) return aIsPlan ? a : b;
    }
    return undefined;
}

/** A plan with no step for this audience must not outrank a campaign that pays it. */
function paysAsPlan(campaign: MerchantReward, audience: RewardAudience) {
    return (
        campaign.subscription !== undefined &&
        getLeadingReward(campaign.subscription, audience) !== undefined
    );
}

/**
 * Pick the single campaign a merchant surface should display: the
 * highest-ranked live one, else the soonest-starting upcoming one.
 */
export function selectDisplayCampaign(
    rewards: readonly MerchantReward[],
    options: SelectDisplayCampaignOptions = {}
): DisplayCampaign | undefined {
    const nowMs = (options.now ?? new Date()).getTime();
    const audience = options.audience ?? "referrer";
    const key = getCurrencyAmountKey(getSupportedCurrency(options.currency));

    const matching = options.targetInteraction
        ? rewards.filter(
              (campaign) =>
                  campaign.interactionTypeKey === options.targetInteraction
          )
        : rewards;
    const active = matching.filter(
        (campaign) =>
            !isExpired(campaign, nowMs) &&
            canEarnOnOrderOfKind(campaign, options.rewardKind)
    );

    const live = active.filter((campaign) => hasStarted(campaign, nowMs));
    if (live.length > 0) {
        // Product match, then reward kind, rank first; value decides within a group.
        const best = live.reduce((a, b) => {
            const preferred = preferredByContext(a, b, options);
            if (preferred) return preferred;
            return campaignRank(b, key, audience) >
                campaignRank(a, key, audience)
                ? b
                : a;
        });
        return {
            campaign: best,
            status: "live",
            matchedProducts: matchedProductsFor(best, options.products),
        };
    }

    const upcoming = active
        .map((campaign) => ({
            campaign,
            startsAt: extractStartDate(campaign.conditions),
        }))
        .filter(
            (entry): entry is { campaign: MerchantReward; startsAt: Date } =>
                entry.startsAt != null
        );
    if (upcoming.length === 0) return undefined;

    // Same grouping as the live branch.
    const soonest = upcoming.reduce((a, b) => {
        const preferred = preferredByContext(a.campaign, b.campaign, options);
        if (preferred) return preferred === a.campaign ? a : b;
        return b.startsAt.getTime() < a.startsAt.getTime() ? b : a;
    });
    return {
        campaign: soonest.campaign,
        status: "upcoming",
        startsAt: soonest.startsAt,
        matchedProducts: matchedProductsFor(soonest.campaign, options.products),
    };
}

/**
 * The single reward a merchant surface should display: the formatted string
 * plus the payout type and raw campaign data behind it.
 */
export type BestReward = {
    /** Locale-neutral reward figure (e.g. `"5 €"`, `"10 %"`), without wording. */
    formatted: string;
    /** {@link formatted} pre-split into integer / decimals / unit. */
    parts?: RewardAmountParts;
    /** Payout type of the selected reward. */
    payoutType: EstimatedReward["payoutType"];
    /** Minimum purchase gating the reward, formatted (e.g. `"10 €"`). */
    minPurchaseAmount?: string;
    /** Whole-day lockup applied before the reward settles. */
    lockupDurationDays?: number;
    /** Raw rewards of the selected campaign, for per-audience breakdowns. */
    referrerReward?: EstimatedReward;
    refereeReward?: EstimatedReward;
    /** Raw minimum purchase value, for percentage worked-examples. */
    minPurchaseValue?: number;
    /**
     * Whether the campaign is gated to a `productScope`. The gate, not the
     * reward basis — use {@link isMatchedItemsBasis} for basis copy.
     */
    isProductScoped: boolean;
    /** See {@link DisplayCampaign.matchedProducts}. */
    matchedProducts?: ProductDetails[];
    /** Frak promotion behind {@link formatted}, see {@link MerchantReward.promotion}. */
    promotion?: RewardPromotion;
    /** {@link formatted} without the promotion, to show the difference. */
    regularFormatted?: string;
    /** {@link formatted} is a plan ceiling: surfaces word it "up to …". */
    upTo?: boolean;
    /** {@link formatted} is a plan floor, more follows: surfaces word it "from …". */
    from?: boolean;
    /** The selected campaign's plan, set even when no figure could be worked out. */
    subscription?: SubscriptionRewards;
};

/** Whether the selected campaign is a subscription plan, figure or not. */
export function isPlanReward(
    best: Pick<BestReward, "subscription"> | undefined
): boolean {
    return best?.subscription !== undefined;
}

/**
 * The figure a surface prints for the selected reward: the plan's own total
 * when it has one, else the leading reward's — unless that is a plan's and
 * prints no money either.
 */
function resolveFigure(
    reward: EstimatedReward,
    plan: ReturnType<typeof formatSubscriptionReward>,
    isPlan: boolean,
    currency: Currency | undefined
): { formatted: string; parts: RewardAmountParts } | undefined {
    if (plan) return plan;
    const parts = formatEstimatedRewardParts(reward, currency);
    if (isPlan && printsAsZeroMoney(parts)) return undefined;
    const formatted = formatRewardOrHide(reward, currency);
    return formatted ? { formatted, parts } : undefined;
}

/**
 * Pick the best campaign for `options` and resolve its `audience`-side reward,
 * or `undefined` when there is nothing worth showing.
 */
export function selectBestReward(
    rewards: readonly MerchantReward[],
    options: SelectDisplayCampaignOptions = {}
): BestReward | undefined {
    const selected = selectDisplayCampaign(rewards, options);
    if (!selected) return undefined;
    const audience = options.audience ?? "referrer";
    const { subscription } = selected.campaign;
    const reward = subscription
        ? getLeadingReward(subscription, audience)
        : audienceReward(selected.campaign, audience);
    if (!reward) return undefined;

    const plan = subscription
        ? formatSubscriptionReward(subscription, audience, options.currency)
        : undefined;
    const figure = resolveFigure(
        reward,
        plan,
        subscription !== undefined,
        options.currency
    );
    if (!figure) return undefined;

    const minPurchase = extractMinPurchaseAmount(selected.campaign.conditions);
    const minPurchaseAmount =
        minPurchase != null
            ? formatAmount(minPurchase, options.currency)
            : undefined;

    const regularReward =
        selected.campaign.promotion?.regular[options.audience ?? "referrer"];
    const promotion = regularReward ? selected.campaign.promotion : undefined;
    const regularFormatted = regularReward
        ? formatRewardOrHide(regularReward, options.currency)
        : undefined;

    const lockupSeconds = selected.campaign.defaultLockupSeconds;
    const lockupDurationDays =
        lockupSeconds && lockupSeconds > 0
            ? Math.round(lockupSeconds / 86_400)
            : undefined;

    return {
        formatted: figure.formatted,
        parts: figure.parts,
        payoutType: reward.payoutType,
        minPurchaseAmount,
        lockupDurationDays,
        referrerReward: selected.campaign.referrer,
        refereeReward: selected.campaign.referee,
        minPurchaseValue: minPurchase ?? undefined,
        isProductScoped: selected.campaign.productScope != null,
        matchedProducts: selected.matchedProducts,
        promotion,
        regularFormatted,
        upTo: plan?.upTo,
        from: plan?.from,
        subscription,
    };
}

/** {@link selectBestReward}, reduced to just the formatted string. */
export function formatBestReward(
    rewards: readonly MerchantReward[],
    options: SelectDisplayCampaignOptions = {}
): string | undefined {
    return selectBestReward(rewards, options)?.formatted;
}
