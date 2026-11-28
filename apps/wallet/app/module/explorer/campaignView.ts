import type {
    EstimatedReward,
    MerchantReward,
    SubscriptionRewards,
} from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import {
    type BestReward,
    extractMinPurchaseAmount,
    formatPromotionEnd,
    isPlanReward,
    selectBestReward,
    selectDisplayCampaign,
} from "@frak-labs/core-sdk/rewards";
import { estimatedRewardsQueryOptions } from "@frak-labs/wallet-shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const SECONDS_PER_DAY = 86400;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

function formatDate(date: Date, locale: string): string {
    return date.toLocaleDateString(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
}

function formatDay(date: Date, locale: string): string {
    return date.toLocaleDateString(locale, {
        weekday: "short",
        day: "numeric",
        month: "long",
    });
}

function getDaysRemaining(end: Date, now: Date): number | null {
    const diffMs = end.getTime() - now.getTime();
    if (diffMs <= 0) return null;
    return Math.ceil(diffMs / MS_PER_DAY);
}

function lockupSecondsToDays(seconds: number | undefined): number | undefined {
    return seconds != null ? Math.floor(seconds / SECONDS_PER_DAY) : undefined;
}

export type CampaignView = {
    status: "live" | "upcoming";
    referrer?: EstimatedReward;
    referee?: EstimatedReward;
    headlineReferrerReward?: string;
    /** The displayed campaign is a subscription plan, whatever figure it has. */
    isPlan: boolean;
    /** The headline is a plan ceiling: word it "up to …". */
    headlineUpTo: boolean;
    /** The headline is a plan floor, more follows: word it "from …". */
    headlineFrom: boolean;
    /** The headline is a share of each payment, not a money amount. */
    headlinePercent: boolean;
    /** The plan's referee figure, when the displayed campaign is a subscription. */
    refereePlanReward?: string;
    refereePlanUpTo: boolean;
    refereePlanFrom: boolean;
    refereePlanPercent: boolean;
    subscription?: SubscriptionRewards;
    formattedStartDate?: string;
    formattedEndDate?: string;
    /** The end date as a day, e.g. "sam. 2 janvier", for the photo. */
    formattedEndDay?: string;
    daysRemaining?: number | null;
    isImmediate: boolean;
    pendingDays?: number;
    minPurchaseAmount?: number;
    minPurchaseDisplay?: string;
    /** Whether the campaign is gated to a `productScope`. This is a gate, not
     * the reward's basis: use `isMatchedItemsBasis` for basis-dependent copy. */
    hasProductScope: boolean;
    /** Referrer share of the purchase campaign: what the Frak welcome bonus pays. */
    welcomeBonus?: EstimatedReward;
    promotion?: CampaignPromotion;
};

/** A Frak promotion boosting this campaign: the view's amounts already include it. */
export type CampaignPromotion = {
    code: string;
    multiplier: number;
    /** Day and month only, e.g. "31 décembre", unlike the campaign's `formattedEndDay`. */
    formattedEnd: string;
    /** The same campaign without the promotion, for the "instead of" amounts. */
    regular: CampaignView | null;
};

function withoutPromotion(rewards: MerchantReward[]): MerchantReward[] {
    return rewards.map(({ promotion, ...reward }) =>
        promotion
            ? {
                  ...reward,
                  referrer: promotion.regular.referrer ?? reward.referrer,
                  referee: promotion.regular.referee ?? reward.referee,
              }
            : reward
    );
}

/** A subscription plan pays no Frak welcome bonus, so it never backs one. */
function purchaseCampaign(
    selected: MerchantReward,
    rewards: MerchantReward[],
    now: Date
): MerchantReward | undefined {
    if (selected.subscription) return undefined;
    if (selected.interactionTypeKey === "purchase") return selected;
    return selectDisplayCampaign(
        rewards.filter((reward) => !reward.subscription),
        { now, targetInteraction: "purchase" }
    )?.campaign;
}

function isPercentFigure(best: BestReward | undefined): boolean {
    return isPlanReward(best) && best?.parts?.unit === "%";
}

/** Exported for `campaignView.test.ts`; the hook below is the only runtime caller. */
export function buildCampaignView(
    rewards: MerchantReward[],
    locale: string,
    now: Date = new Date()
): CampaignView | null {
    const selected = selectDisplayCampaign(rewards, { now });
    if (!selected) return null;

    const { campaign, status, startsAt } = selected;
    const referrerBest = selectBestReward([campaign], { now });
    const refereeBest = campaign.subscription
        ? selectBestReward([campaign], { now, audience: "referee" })
        : undefined;
    const minPurchaseAmount = extractMinPurchaseAmount(campaign.conditions);
    const pendingDays = lockupSecondsToDays(campaign.defaultLockupSeconds);
    const endDate = campaign.expiresAt
        ? new Date(campaign.expiresAt)
        : undefined;

    return {
        status,
        referrer: campaign.referrer,
        referee: campaign.referee,
        headlineReferrerReward: referrerBest?.formatted,
        isPlan: campaign.subscription !== undefined,
        headlineUpTo: referrerBest?.upTo === true,
        headlineFrom: referrerBest?.from === true,
        headlinePercent: isPercentFigure(referrerBest),
        refereePlanReward: refereeBest?.formatted,
        refereePlanUpTo: refereeBest?.upTo === true,
        refereePlanFrom: refereeBest?.from === true,
        refereePlanPercent: isPercentFigure(refereeBest),
        subscription: campaign.subscription,
        formattedStartDate: startsAt ? formatDate(startsAt, locale) : undefined,
        formattedEndDate: endDate ? formatDate(endDate, locale) : undefined,
        formattedEndDay: endDate ? formatDay(endDate, locale) : undefined,
        daysRemaining: endDate ? getDaysRemaining(endDate, now) : undefined,
        isImmediate: pendingDays == null || pendingDays === 0,
        pendingDays,
        minPurchaseAmount,
        minPurchaseDisplay:
            minPurchaseAmount != null && minPurchaseAmount > 0
                ? formatAmount(minPurchaseAmount)
                : undefined,
        hasProductScope: campaign.productScope != null,
        welcomeBonus: purchaseCampaign(campaign, rewards, now)?.referrer,
        promotion: campaign.promotion && {
            code: campaign.promotion.code,
            multiplier: campaign.promotion.multiplier,
            formattedEnd: formatPromotionEnd(campaign.promotion.endsAt, locale),
            regular: buildCampaignView(withoutPromotion(rewards), locale, now),
        },
    };
}

/**
 * Fetches the merchant's estimated rewards and derives the display campaign
 * view, memoized on the rewards + active language. Shared by the explorer card
 * and detail surfaces.
 *
 * `enabled: false` defers the network call (e.g. until the card nears the
 * viewport) — the query stays idle and the view resolves to null until then.
 */
export function useCampaignView(
    merchantId: string,
    { enabled = true }: { enabled?: boolean } = {}
): CampaignView | null {
    const { i18n } = useTranslation();
    const options = estimatedRewardsQueryOptions(merchantId);
    const { data: rewards } = useQuery({
        ...options,
        enabled: options.enabled && enabled,
    });
    return useMemo(
        () => buildCampaignView(rewards ?? [], i18n.language),
        [rewards, i18n.language]
    );
}
