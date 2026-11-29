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

/** Percentage rewards carry no concrete amount to advertise. */
export function isPercentFigure(best: BestReward): boolean {
    return best.upTo || best.from
        ? best.parts?.unit === "%"
        : best.payoutType === "percentage";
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
 * @returns The formatted reward (undefined for percentage rewards), `upTo`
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
    const [reward, setReward] = useState<string | undefined>(undefined);
    const [upTo, setUpTo] = useState(false);
    const [from, setFrom] = useState(false);
    const [plan, setPlan] = useState(false);
    const [hasReward, setHasReward] = useState(false);
    const [promotion, setPromotion] = useState<PromotionOffer | undefined>();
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
        if (!shouldUseReward || !isSetUp) return;

        getMerchantRewards()
            .then((rewards) => {
                const best = selectBestReward(rewards, {
                    currency: window.FrakSetup?.config?.metadata?.currency,
                    targetInteraction,
                    audience,
                    products,
                    rewardKind,
                });
                setHasReward(best !== undefined);
                if (best && !isPercentFigure(best)) {
                    setReward(wordReward(best, wording));
                    setUpTo(best.upTo === true);
                    setFrom(best.from === true);
                    setPlan(isPlanReward(best));
                    setPromotion(
                        promotionOffer({
                            promotion: best.promotion,
                            amount: best.formatted,
                            regular: best.regularFormatted,
                            payoutType: best.payoutType,
                        })
                    );
                }
            })
            .catch(() => {
                // Silently swallow — reward text is non-critical
            });
    }, [
        shouldUseReward,
        isSetUp,
        targetInteraction,
        audience,
        products,
        rewardKind,
        wording,
    ]);

    return { reward, upTo, from, plan, hasReward, promotion };
}

/** A second copy of the SDK loaded after setup skips its own, so an existing client counts too. */
function isSdkSetUp(): boolean {
    return sdkConfigStore.isScoped || !!window.FrakSetup?.client;
}
