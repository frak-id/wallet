import type { EstimatedReward, MerchantReward } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import {
    extractMinPurchaseAmount,
    formatRewardOrHide,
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

/** Promotions are scheduled in Paris time, so every device shows the same day. */
export function formatPromotionEnd(endsAt: string, locale: string): string {
    return new Date(endsAt).toLocaleDateString(locale, {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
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
    name: string;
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

function purchaseCampaign(
    selected: MerchantReward,
    rewards: MerchantReward[],
    now: Date
): MerchantReward | undefined {
    if (selected.interactionTypeKey === "purchase") return selected;
    return selectDisplayCampaign(rewards, {
        now,
        targetInteraction: "purchase",
    })?.campaign;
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
    const minPurchaseAmount = extractMinPurchaseAmount(campaign.conditions);
    const pendingDays = lockupSecondsToDays(campaign.defaultLockupSeconds);
    const endDate = campaign.expiresAt
        ? new Date(campaign.expiresAt)
        : undefined;

    return {
        status,
        referrer: campaign.referrer,
        referee: campaign.referee,
        headlineReferrerReward: formatRewardOrHide(campaign.referrer),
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
            name: campaign.promotion.name,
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
