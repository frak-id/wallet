import {
    type InteractionTypeKey,
    type ProductDetails,
    type RewardKind,
    sdkConfigStore,
} from "@frak-labs/core-sdk";
import { getMerchantRewards } from "@frak-labs/core-sdk/actions";
import {
    type BestReward,
    isPlanReward,
    type RewardAudience,
    selectBestReward,
} from "@frak-labs/core-sdk/rewards";
import { useLayoutEffect, useState } from "preact/hooks";
import { rewardWordingCopy, wordReward } from "@/i18n/rewardWording";
import { type PromotionOffer, promotionOffer } from "@/rewards/promotionOffer";
import { useLang } from "./useLang";

type UseRewardResult = {
    reward: string | undefined;
    upTo: boolean;
    from: boolean;
    plan: boolean;
    hasReward: boolean;
    promotion?: PromotionOffer;
};

/** One-shot percentage rewards carry no concrete amount to advertise; a plan's share of each payment does. */
export function isPercentFigure(best: BestReward): boolean {
    return !isPlanReward(best) && best.payoutType === "percentage";
}

/**
 * Hook to fetch and format the best reward for a given interaction type.
 *
 * Calls `getMerchantRewards`, which needs no client, so the amount shows once
 * the SDK is set up. Returns the best live reward for the `audience` side,
 * worded in the active language ("up to …" for a plan ceiling, "from …" for a
 * plan floor).
 *
 * @param shouldUseReward - Whether to fetch the reward at all
 * @param targetInteraction - Optional filter by interaction type (e.g. "purchase")
 * @param audience - Reward side to display: `"referrer"` (default) or `"referee"`
 * @param products - The products currently in view, when known. Purely
 * advisory (see `matchesProductScope`): deprioritizes campaigns matching none
 * of them, and changes nothing when omitted.
 * @param rewardKind - The kind of order behind the surface: `"purchase"`
 * never advertises a subscription campaign, `"subscription"` prefers one and
 * falls back to the purchase campaigns a subscription checkout also earns.
 * Omit it when unknown or when the product offers both.
 * @returns The formatted reward (undefined for a one-shot percentage), `upTo`
 * (a plan ceiling), `from` (a plan floor), `plan` (the reward comes from a
 * subscription plan), `hasReward`, true once any matching reward exists,
 * percentage included, and the Frak promotion boosting that reward, if any.
 */
export function useReward(
    shouldUseReward: boolean,
    targetInteraction?: InteractionTypeKey,
    audience?: RewardAudience,
    products?: ProductDetails[],
    rewardKind?: RewardKind
): UseRewardResult {
    const wording = rewardWordingCopy[useLang()];
    const [result, setResult] = useState(NO_REWARD);
    const [isSetUp, setIsSetUp] = useState(isSdkSetUp);

    // A component can mount before setup; fetching then would hit the default backend without the merchant id.
    useLayoutEffect(() => {
        if (isSetUp) return;
        const check = () => {
            if (isSdkSetUp()) setIsSetUp(true);
        };
        check();
        window.addEventListener("frak:config", check);
        return () => window.removeEventListener("frak:config", check);
    }, [isSetUp]);

    // Layout effect: a cached reward then lands before paint, so the button's first frame shows it.
    useLayoutEffect(() => {
        // An unchanged result keeps its identity: `products` can be a new array on every render.
        const show = (next: UseRewardResult) =>
            setResult((current) =>
                JSON.stringify(current) === JSON.stringify(next)
                    ? current
                    : next
            );
        if (!shouldUseReward || !isSetUp) {
            show(NO_REWARD);
            return;
        }

        let outdated = false;
        getMerchantRewards()
            .then((rewards) => {
                if (outdated) return;
                const best = selectBestReward(rewards, {
                    currency: window.FrakSetup?.config?.metadata?.currency,
                    targetInteraction,
                    audience,
                    products,
                    rewardKind,
                });
                show(toResult(best, wording));
            })
            .catch(() => {
                // The reward text is non-critical, but one fetched for other inputs is wrong.
                if (!outdated) show(NO_REWARD);
            });
        return () => {
            outdated = true;
        };
    }, [
        shouldUseReward,
        isSetUp,
        targetInteraction,
        audience,
        products,
        rewardKind,
        wording,
    ]);

    return result;
}

const NO_REWARD: UseRewardResult = {
    reward: undefined,
    upTo: false,
    from: false,
    plan: false,
    hasReward: false,
};

function toResult(
    best: BestReward | undefined,
    wording: Parameters<typeof wordReward>[1]
): UseRewardResult {
    if (!best) return NO_REWARD;
    if (isPercentFigure(best)) return { ...NO_REWARD, hasReward: true };
    return {
        reward: wordReward(best, wording),
        upTo: best.upTo === true,
        from: best.from === true,
        plan: isPlanReward(best),
        hasReward: true,
        promotion: promotionOffer({
            promotion: best.promotion,
            amount: best.formatted,
            regular: best.regularFormatted,
            payoutType: best.payoutType,
        }),
    };
}

/** A second copy of the SDK loaded after setup skips its own, so an existing client counts too. */
function isSdkSetUp(): boolean {
    return sdkConfigStore.isScoped || !!window.FrakSetup?.client;
}
