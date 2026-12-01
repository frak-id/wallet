import type { InteractionTypeKey, ProductDetails } from "@frak-labs/core-sdk";
import { getMerchantRewards } from "@frak-labs/core-sdk/actions";
import {
    type RewardAudience,
    selectBestReward,
} from "@frak-labs/core-sdk/rewards";
import { useLayoutEffect, useState } from "preact/hooks";

/**
 * Hook to fetch and format the best reward for a given interaction type.
 *
 * Calls `getMerchantRewards`, which needs no client, so the amount shows as
 * soon as the component renders. Picks the highest-value reward across all
 * matching live campaigns for the requested `audience` side, and returns it as
 * a formatted string.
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
    const [reward, setReward] = useState<string | undefined>(undefined);
    const [hasReward, setHasReward] = useState(false);

    // Layout effect: a cached reward then lands before paint, so the button's first frame shows it.
    useLayoutEffect(() => {
        if (!shouldUseReward) return;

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
                    setReward(best.formatted);
                }
            })
            .catch(() => {
                // Silently swallow — reward text is non-critical
            });
    }, [shouldUseReward, targetInteraction, audience, products]);

    return { reward, hasReward };
}
