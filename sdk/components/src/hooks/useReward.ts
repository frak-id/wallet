import {
    type InteractionTypeKey,
    type ProductDetails,
    sdkConfigStore,
} from "@frak-labs/core-sdk";
import { getMerchantRewards } from "@frak-labs/core-sdk/actions";
import {
    type BestReward,
    type RewardAudience,
    selectBestReward,
} from "@frak-labs/core-sdk/rewards";
import { useLayoutEffect, useState } from "preact/hooks";
import {
    type RewardWordingCopy,
    rewardWordingCopy,
} from "@/i18n/rewardWording";
import { useLang } from "./useLang";

function wordReward(
    best: Pick<BestReward, "formatted" | "upTo">,
    wording: RewardWordingCopy
): string {
    return best.upTo
        ? wording.upTo.replaceAll("{REWARD}", () => best.formatted)
        : best.formatted;
}

/**
 * Hook to fetch and format the best reward for a given interaction type.
 *
 * Calls `getMerchantRewards`, which needs no client, so the amount shows as
 * soon as the SDK is set up. Picks the highest-value reward across all
 * matching live campaigns for the requested `audience` side, and returns it as
 * a formatted string, worded in the active language ("up to …" for plans).
 *
 * @param shouldUseReward - Whether to fetch the reward at all
 * @param targetInteraction - Optional filter by interaction type (e.g. "purchase")
 * @param audience - Reward side to display: `"referrer"` (default) or `"referee"`
 * @param products - The products currently in view, when known. Purely
 * advisory (see `matchesProductScope`): deprioritizes campaigns matching none
 * of them, and changes nothing when omitted.
 * @returns The formatted reward (undefined for percentage rewards) and
 * `hasReward`, true once any matching reward exists, percentage included.
 */
export function useReward(
    shouldUseReward: boolean,
    targetInteraction?: InteractionTypeKey,
    audience?: RewardAudience,
    products?: ProductDetails[]
) {
    const wording = rewardWordingCopy[useLang()];
    const [reward, setReward] = useState<string | undefined>(undefined);
    const [hasReward, setHasReward] = useState(false);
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
                });
                setHasReward(best !== undefined);
                // Percentage rewards carry no concrete amount to advertise.
                if (best && best.payoutType !== "percentage") {
                    setReward(wordReward(best, wording));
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
        wording,
    ]);

    return { reward, hasReward };
}

/** A second copy of the SDK loaded after setup skips its own, so an existing client counts too. */
function isSdkSetUp(): boolean {
    return sdkConfigStore.isScoped || !!window.FrakSetup?.client;
}
