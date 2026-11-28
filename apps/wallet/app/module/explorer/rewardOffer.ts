import type { EstimatedReward } from "@frak-labs/core-sdk";
import { formatRewardOrHide } from "@frak-labs/core-sdk/rewards";
import { useReferralStatus } from "@frak-labs/wallet-shared";
import { useMemo } from "react";
import { addRewards } from "./addRewards";
import type { CampaignView } from "./campaignView";
import type { PlanWording } from "./planAmount";

type ReferralStatusSlice = {
    crossMerchantReferrer: object | null;
    merchantReferrer: object | null;
    frakReferral: { claimedMerchantIds: readonly string[] } | null;
};

export type PurchaseOffer = PlanWording & {
    cashback?: EstimatedReward;
    /** One-time Frak welcome bonus, paid on top of `cashback`. */
    welcomeBonus?: EstimatedReward;
    /** Cashback + bonus as one reward; unset when their shapes can't be added exactly. */
    total?: EstimatedReward;
    amount: string;
};

export type ShareOffer = PlanWording & {
    amount: string;
};

export type RewardOffer = {
    purchase?: PurchaseOffer;
    share?: ShareOffer;
};

function purchaseTotal(
    cashback: EstimatedReward | undefined,
    welcomeBonus: EstimatedReward | undefined
): { total?: EstimatedReward; amount?: string } {
    if (cashback && welcomeBonus) {
        const total = addRewards(cashback, welcomeBonus);
        return {
            total,
            amount: total
                ? formatRewardOrHide(total)
                : `${formatRewardOrHide(cashback)} + ${formatRewardOrHide(welcomeBonus)}`,
        };
    }
    const single = welcomeBonus ?? cashback;
    return { total: single, amount: formatRewardOrHide(single) };
}

/**
 * Splits a campaign into what this user earns by buying and by sharing.
 * `status` without a `merchantId` scope can't see a friend link shadowing
 * Frak, so the bonus is then a hint rather than a promise.
 */
export function buildRewardOffer(
    view: CampaignView | null,
    status: ReferralStatusSlice | undefined,
    merchantId: string
): RewardOffer {
    if (!view) return {};

    const hasReferrer =
        status?.crossMerchantReferrer != null ||
        status?.merchantReferrer != null;
    const isBonusEligible =
        status?.frakReferral != null &&
        status.merchantReferrer == null &&
        !status.frakReferral.claimedMerchantIds.includes(merchantId);

    const cashback =
        hasReferrer || !view.isReferralOnly
            ? keepIfDisplayable(view.referee)
            : undefined;
    const welcomeBonus = isBonusEligible
        ? keepIfDisplayable(view.welcomeBonus)
        : undefined;
    const { total, amount } = view.isPlan
        ? { total: undefined, amount: cashback && view.refereePlanReward }
        : purchaseTotal(cashback, welcomeBonus);

    return {
        purchase: amount
            ? {
                  cashback,
                  welcomeBonus,
                  total,
                  amount,
                  ...refereePlanWording(view),
              }
            : undefined,
        share: view.headlineReferrerReward
            ? {
                  amount: view.headlineReferrerReward,
                  ...headlinePlanWording(view),
              }
            : undefined,
    };
}

function refereePlanWording(view: CampaignView): PlanWording {
    if (!view.isPlan) return {};
    return {
        isPlan: true,
        upTo: view.refereePlanUpTo || undefined,
        from: view.refereePlanFrom || undefined,
        percent: view.refereePlanPercent || undefined,
    };
}

function headlinePlanWording(view: CampaignView): PlanWording {
    if (!view.isPlan) return {};
    return {
        isPlan: true,
        upTo: view.headlineUpTo || undefined,
        from: view.headlineFrom || undefined,
        percent: view.headlinePercent || undefined,
    };
}

function keepIfDisplayable(
    reward: EstimatedReward | undefined
): EstimatedReward | undefined {
    return formatRewardOrHide(reward) ? reward : undefined;
}

/**
 * `merchantScoped` costs one status request per merchant: detail only, cards
 * share the global status.
 */
export function useRewardOffer(
    view: CampaignView | null,
    merchantId: string,
    { merchantScoped = false }: { merchantScoped?: boolean } = {}
): RewardOffer {
    const { data: status } = useReferralStatus(
        merchantScoped ? { merchantId } : {}
    );
    return useMemo(
        () => buildRewardOffer(view, status, merchantId),
        [view, status, merchantId]
    );
}
