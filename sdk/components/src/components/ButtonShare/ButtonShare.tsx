import {
    type InteractionTypeKey,
    type SharingPageProduct,
    sanitizeSharingProducts,
    trackEvent,
} from "@frak-labs/core-sdk";
import { useCallback, useEffect, useMemo, useRef } from "preact/hooks";
import { openSharingPage } from "@/actions/sharingPage";
import { useClientReady } from "@/hooks/useClientReady";
import { useGlobalComponents } from "@/hooks/useGlobalComponents";
import { useLang } from "@/hooks/useLang";
import { useLightDomStyles } from "@/hooks/useLightDomStyles";
import { usePlacement } from "@/hooks/usePlacement";
import { useReward } from "@/hooks/useReward";
import { buttonShareCopy } from "@/i18n/buttonShare";
import { fillRewardPlaceholder } from "@/rewards/placeholder";
import { resolveRewardKind } from "@/rewards/rewardKind";
import type { ButtonShareProps } from "./types";

/**
 * Button to share the current page
 *
 * @param args
 * @returns The share button with `<button>` tag
 *
 * @group components
 *
 * @example
 * Basic usage:
 * ```html
 * <frak-button-share></frak-button-share>
 * ```
 *
 * @example
 * Using a custom text:
 * ```html
 * <frak-button-share text="Share and earn!"></frak-button-share>
 * ```
 *
 * @example
 * Using a custom class:
 * ```html
 * <frak-button-share classname="button button-primary"></frak-button-share>
 * ```
 *
 * @example
 * Embedding the live reward amount. Include `{REWARD}` in `text` and the
 * SDK fetches + substitutes the estimated reward at render time, adding
 * "up to" or "from" itself for a subscription plan. Provide
 * `no-reward-text` as a fallback when no reward is available:
 * ```html
 * <frak-button-share text="Share and earn {REWARD}!" no-reward-text="Share and earn!"></frak-button-share>
 * ```
 *
 * @example
 * Same as above, scoped to a specific interaction type so the reward
 * estimate matches that flow:
 * ```html
 * <frak-button-share text="Share and earn {REWARD}!" no-reward-text="Share and earn!" target-interaction="custom.customerMeeting"></frak-button-share>
 * ```
 *
 * @example
 * On a subscription-only product, set the reward kind so a subscription
 * campaign is advertised ("purchase" for a one-time-only product, never a
 * subscription campaign). Leave it out when the product offers both:
 * ```html
 * <frak-button-share text="Share and earn {REWARD}!" reward-kind="subscription"></frak-button-share>
 * ```
 *
 * @example
 * On a product page, pass the displayed product(s) so a matching
 * `productScope`d campaign is preferred and the sharing page can render product
 * cards:
 * ```html
 * <frak-button-share text="Share and earn {REWARD}!" products='[{"title":"Shoes","sku":"SHOE-42","unitPrice":79.90}]'></frak-button-share>
 * ```
 *
 * @see {@link @frak-labs/core-sdk!actions.displaySharingPage | `displaySharingPage()`} for more info about the sharing-page flow
 * @see {@link @frak-labs/core-sdk!actions.getMerchantRewards | `getMerchantRewards()`} for more info about the estimated reward fetching
 */
export function ButtonShare({
    placement: placementId,
    text,
    classname = "",
    noRewardText,
    targetInteraction,
    rewardKind,
    products,
    clickAction: rawClickAction,
    preview,
}: ButtonShareProps) {
    const isPreview = !!preview;
    const lang = useLang();
    const placement = usePlacement(placementId);
    const globalComponents = useGlobalComponents();
    const componentConfig =
        placement?.components?.buttonShare ?? globalComponents?.buttonShare;

    useLightDomStyles("frak-button-share", placementId, componentConfig?.css);

    const resolvedTargetInteraction: InteractionTypeKey | undefined =
        placement?.targetInteraction !== undefined
            ? (placement.targetInteraction as InteractionTypeKey)
            : targetInteraction;

    const resolvedRewardKind = resolveRewardKind(
        placement?.rewardKind,
        rewardKind
    );

    const resolvedText =
        componentConfig?.text ?? text ?? buttonShareCopy[lang].text;
    const resolvedNoRewardText = componentConfig?.noRewardText ?? noRewardText;

    const wantsReward = resolvedText.includes("{REWARD}");
    const resolvedClickAction =
        componentConfig?.clickAction ?? rawClickAction ?? "sharing-page";
    const { shouldRender, isHidden, isClientReady } = useClientReady();
    // Sanitized once: the array feeds both reward selection below and the
    // sharing-page RPC on click.
    const parsedProducts = useMemo<SharingPageProduct[] | undefined>(
        () => sanitizeSharingProducts(products),
        [products]
    );
    const { reward } = useReward(
        wantsReward && shouldRender,
        resolvedTargetInteraction,
        undefined,
        parsedProducts,
        resolvedRewardKind
    );

    const btnText = useMemo(() => {
        if (!wantsReward) return resolvedText;
        if (reward) return fillRewardPlaceholder(resolvedText, reward);
        return (
            resolvedNoRewardText ??
            fillRewardPlaceholder(resolvedText, undefined)
        );
    }, [wantsReward, resolvedText, resolvedNoRewardText, reward]);

    const trackedImpressionRef = useRef(false);

    // `reward` is read but kept out of the deps: it arrives async, and a
    // re-run would bill a second impression for one render of the button.
    useEffect(() => {
        if (isPreview || trackedImpressionRef.current) return;
        if (!isClientReady || !shouldRender || isHidden) return;
        trackEvent(window.FrakSetup?.client, "share_button_impression", {
            placement: placementId,
            target_interaction: resolvedTargetInteraction,
            has_reward: Boolean(reward),
        });
        trackedImpressionRef.current = true;
    }, [
        isPreview,
        isClientReady,
        shouldRender,
        isHidden,
        placementId,
        resolvedTargetInteraction,
    ]);

    const onClick = useCallback(() => {
        if (isPreview) return;
        trackEvent(window.FrakSetup.client, "share_button_clicked", {
            placement: placementId,
            target_interaction: resolvedTargetInteraction,
            has_reward: Boolean(reward),
            click_action: resolvedClickAction,
        });
        // Every click routes to the full-page sharing UI, including the
        // `share-modal` and `embedded-wallet` configs.
        openSharingPage(
            "share_button",
            resolvedTargetInteraction,
            placementId,
            {
                products: parsedProducts,
                rewardKind: resolvedRewardKind,
            }
        );
    }, [
        isPreview,
        resolvedClickAction,
        resolvedTargetInteraction,
        placementId,
        reward,
        parsedProducts,
        resolvedRewardKind,
    ]);

    if (!isPreview && (!shouldRender || isHidden)) {
        return null;
    }

    const buttonClass = ["button", "button__fadeIn", classname]
        .filter(Boolean)
        .join(" ");

    return (
        <button
            type={"button"}
            disabled={!isPreview && !isClientReady}
            class={buttonClass}
            onClick={onClick}
        >
            {btnText}
        </button>
    );
}
