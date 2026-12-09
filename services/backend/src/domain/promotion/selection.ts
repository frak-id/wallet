import type { AssetLogRecipientType } from "../rewards/schemas";
import type { PromotionSelect } from "./db/schema";
import type { PromotionStatus, RewardPromotion } from "./schemas";

type PromotionWindow = Pick<
    PromotionSelect,
    "startsAt" | "endsAt" | "disabledAt" | "budget" | "budgetUsed"
>;

export function promotionStatus(
    promotion: PromotionWindow,
    now: Date
): PromotionStatus {
    if (promotion.disabledAt) return "disabled";
    if (now < promotion.startsAt) return "scheduled";
    if (now >= promotion.endsAt) return "ended";
    if (promotion.budgetUsed >= promotion.budget) return "exhausted";
    return "live";
}

/** Whether `promotion` boosts rewards earned at `at`. */
export function isPromotionLive(promotion: PromotionWindow, at: Date): boolean {
    return promotionStatus(promotion, at) === "live";
}

export type PromotionTarget = {
    merchantId: string;
    /** Listed on the explorer, the scope of a promotion without merchant list. */
    explorerListed: boolean;
};

export function promotionTargets(
    promotion: Pick<PromotionSelect, "merchantIds">,
    target: PromotionTarget
): boolean {
    if (promotion.merchantIds === null) return target.explorerListed;
    return promotion.merchantIds.includes(target.merchantId);
}

/** Promotions never stack: the highest live multiplier for the brand wins. */
export function selectPromotion<P extends PromotionSelect>(
    promotions: readonly P[],
    target: PromotionTarget,
    at: Date
): P | null {
    let best: P | null = null;
    for (const promotion of promotions) {
        if (!isPromotionLive(promotion, at)) continue;
        if (!promotionTargets(promotion, target)) continue;
        if (!best || outranks(promotion, best)) best = promotion;
    }
    return best;
}

// Overlapping promotions never stack: the highest multiplier wins, then the oldest.
function outranks(a: PromotionSelect, b: PromotionSelect): boolean {
    if (a.multiplier !== b.multiplier) return a.multiplier > b.multiplier;
    return a.createdAt.getTime() < b.createdAt.getTime();
}

/** Takes any reward recipient: a `winner` prize is never boosted. */
export function boostsRecipient(
    promotion: Pick<PromotionSelect, "recipients">,
    recipient: AssetLogRecipientType
): boolean {
    return promotion.recipients.some((covered) => covered === recipient);
}

export function toRewardPromotion(promotion: PromotionSelect): RewardPromotion {
    return {
        code: promotion.code,
        name: promotion.name,
        multiplier: promotion.multiplier,
        recipients: promotion.recipients,
        startsAt: promotion.startsAt.toISOString(),
        endsAt: promotion.endsAt.toISOString(),
    };
}
