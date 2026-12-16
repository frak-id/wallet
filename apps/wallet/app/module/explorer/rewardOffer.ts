import type { EstimatedReward } from "@frak-labs/core-sdk";
import { formatRewardOrHide } from "@frak-labs/core-sdk/rewards";
import { useReferralStatus } from "@frak-labs/wallet-shared";
import { useMemo } from "react";
import { addRewards } from "./addRewards";
import type { CampaignPromotion, CampaignView } from "./campaignView";
import type { PlanWording } from "./planAmount";

type ReferralStatusSlice = {
    merchantReferrer: object | null;
    crossMerchantReferrer: object | null;
    frakReferral: { claimedMerchantIds: readonly string[] } | null;
};

export type PurchaseOffer = PlanWording &
    (
        | {
              /** One-time Frak welcome bonus, paid on top of the referee cashback when there is one. */
              source: "welcome";
              welcomeBonus: EstimatedReward;
              cashback?: EstimatedReward;
              /** The sum when cashback + bonus add up exactly; otherwise both, spelled out. */
              amount: string;
          }
        | {
              /** `friend`: a person referred this user, through a merchant or a cross-merchant link. */
              source: "friend" | "standard";
              cashback: EstimatedReward;
              amount: string;
          }
    );

export type ShareOffer = PlanWording & {
    amount: string;
};

export type RewardOffer = {
    purchase?: PurchaseOffer;
    share?: ShareOffer;
    promotion?: OfferPromotion;
};

export type OfferPromotion = Omit<CampaignPromotion, "regular"> & {
    regular: RewardOffer;
};

function welcomeOffer(
    cashback: EstimatedReward | undefined,
    welcomeBonus: EstimatedReward
): PurchaseOffer | undefined {
    if (!cashback) {
        const amount = formatRewardOrHide(welcomeBonus);
        if (!amount) return undefined;
        return { source: "welcome", welcomeBonus, amount };
    }
    const total = addRewards(cashback, welcomeBonus);
    const amount = total
        ? formatRewardOrHide(total)
        : `${formatRewardOrHide(cashback)} + ${formatRewardOrHide(welcomeBonus)}`;
    if (!amount) return undefined;
    return { source: "welcome", welcomeBonus, cashback, amount };
}

function hasFriendReferrer(status: ReferralStatusSlice | undefined): boolean {
    return (
        status?.merchantReferrer != null ||
        status?.crossMerchantReferrer != null
    );
}

/**
 * Splits a campaign into what this user earns by buying and by sharing.
 * Every user counts as referred (a friend, or Frak implicitly), so the referee
 * cashback always shows. `status` without a `merchantId` scope can't see a
 * merchant-scoped friend link, so the bonus is then a hint, not a promise.
 */
export function buildRewardOffer(
    view: CampaignView | null,
    status: ReferralStatusSlice | undefined,
    merchantId: string
): RewardOffer {
    if (!view) return {};

    const isBonusEligible =
        status?.frakReferral != null &&
        status.merchantReferrer == null &&
        !status.frakReferral.claimedMerchantIds.includes(merchantId);

    const cashback = keepIfDisplayable(view.referee);
    const welcomeBonus = isBonusEligible
        ? keepIfDisplayable(view.welcomeBonus)
        : undefined;

    const promotion = view.promotion && {
        ...view.promotion,
        regular: buildRewardOffer(view.promotion.regular, status, merchantId),
    };
    return {
        purchase: view.isPlan
            ? planPurchase(cashback, view, status)
            : buildPurchase(cashback, welcomeBonus, status),
        share: view.headlineReferrerReward
            ? {
                  amount: view.headlineReferrerReward,
                  ...headlinePlanWording(view),
              }
            : undefined,
        promotion,
    };
}

function buildPurchase(
    cashback: EstimatedReward | undefined,
    welcomeBonus: EstimatedReward | undefined,
    status: ReferralStatusSlice | undefined
): PurchaseOffer | undefined {
    if (welcomeBonus) return welcomeOffer(cashback, welcomeBonus);
    const amount = formatRewardOrHide(cashback);
    if (!cashback || !amount) return undefined;
    return {
        source: hasFriendReferrer(status) ? "friend" : "standard",
        cashback,
        amount,
    };
}

/** A plan pays no welcome bonus; its figure is the plan's, not the first step's. */
function planPurchase(
    cashback: EstimatedReward | undefined,
    view: CampaignView,
    status: ReferralStatusSlice | undefined
): PurchaseOffer | undefined {
    const amount = view.refereePlanReward;
    if (!cashback || !amount) return undefined;
    return {
        source: hasFriendReferrer(status) ? "friend" : "standard",
        cashback,
        amount,
        ...refereePlanWording(view),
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
