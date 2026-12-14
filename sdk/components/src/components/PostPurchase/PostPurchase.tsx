import type {
    Currency,
    GetMerchantInformationReturnType,
    Language,
    ProductDetails,
    RewardKind,
    RewardPromotion,
    SharingPageProduct,
    UserReferralStatusType,
} from "@frak-labs/core-sdk";
import { sanitizeSharingProducts, trackEvent } from "@frak-labs/core-sdk";
import {
    getMerchantInformation,
    getUserReferralStatus,
    trackPurchaseStatus,
} from "@frak-labs/core-sdk/actions";
import {
    type BestReward,
    formatRewardOrHide,
    isPlanReward,
    type RewardAudience,
    selectBestReward,
    selectDisplayCampaign,
} from "@frak-labs/core-sdk/rewards";
import { LogoFrakWithName } from "@frak-labs/design-system/icons";
import { FrakRpcError, RpcErrorCodes } from "@frak-labs/frame-connector";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "preact/hooks";
import { openSharingPage } from "@/actions/sharingPage";
import { useClientReady } from "@/hooks/useClientReady";
import { useGlobalComponents } from "@/hooks/useGlobalComponents";
import { useLang } from "@/hooks/useLang";
import { useLightDomStyles } from "@/hooks/useLightDomStyles";
import { usePlacement } from "@/hooks/usePlacement";
import { isPercentFigure } from "@/hooks/useReward";
import { type PostPurchaseCopy, postPurchaseCopy } from "@/i18n/postPurchase";
import { rewardWordingCopy, wordReward } from "@/i18n/rewardWording";
import { PromotionText } from "@/rewards/PromotionText";
import { fillRewardPlaceholder } from "@/rewards/placeholder";
import { type PromotionOffer, promotionOffer } from "@/rewards/promotionOffer";
import { resolveRewardKind } from "@/rewards/rewardKind";
import { cssSource as sharedBaseCss } from "@/styles/sharedBaseCss.css";
import { GiftIcon } from "../icons/GiftIcon";
import { CARD_INTERACTION, ClaimButton, useRefereeClaim } from "./ClaimButton";
import {
    actions,
    badge,
    card,
    cardLeft,
    cardRight,
    cssSource,
    customImage,
    frakLogo,
    giftIcon,
    icon,
    imageWrapper,
    message,
    promotionLine,
    sideBySide,
} from "./PostPurchase.css";
import type { PostPurchaseProps } from "./types";
import { useFitsBesideGift } from "./useFitsBesideGift";

/**
 * `onChainMetadata.domain` is a bare host and `sharing-url` defaults to `""` in
 * the WordPress shortcode; both would throw inside `FrakContextManager.update`.
 */
export function resolveShareBaseUrl(
    value: string | undefined
): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;

    const candidate = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
    try {
        return new URL(candidate).toString();
    } catch {
        return undefined;
    }
}

function refereeDefaultText(defaults: PostPurchaseCopy, isPlan: boolean) {
    return isPlan ? defaults.refereeTextPlan : defaults.refereeText;
}

function referrerDefaultText(defaults: PostPurchaseCopy, isPlan: boolean) {
    return isPlan ? defaults.referrerTextPlan : defaults.referrerText;
}

/**
 * Resolved context computed locally from referral status + merchant info.
 */
type ResolvedPostPurchaseContext = {
    variant: "referrer" | "referee";
    reward: BestReward | undefined;
    merchantDomain: string | undefined;
    promotion: RewardPromotion | undefined;
};

/**
 * Given referral status and merchant info, compute the display variant
 * and pick the appropriate purchase reward.
 */
function resolvePostPurchaseContext(
    referralStatus: UserReferralStatusType | null,
    merchantInfo: GetMerchantInformationReturnType,
    currency: Currency | undefined,
    products: ProductDetails[] | undefined,
    rewardKind: RewardKind | undefined
): ResolvedPostPurchaseContext | null {
    const audience: RewardAudience = referralStatus?.isReferred
        ? "referee"
        : "referrer";
    const selected = selectDisplayCampaign(merchantInfo.rewards, {
        targetInteraction: CARD_INTERACTION,
        currency,
        audience,
        products,
        rewardKind,
    });
    if (!selected) return null;

    const { campaign } = selected;
    // A referred user sees the referee side only when the campaign defines one;
    // otherwise fall back to the referrer reward (and the sharer prompt).
    const variant =
        referralStatus?.isReferred && campaign.referee ? "referee" : "referrer";
    const reward = selectBestReward([campaign], {
        currency,
        audience: variant,
        products,
        rewardKind,
    });

    return {
        variant,
        reward,
        merchantDomain: merchantInfo.onChainMetadata.domain,
        promotion: campaign.promotion,
    };
}

/** A percentage figure has no amount to advertise; a plan's claim names none either. */
function wordedRewardTexts(
    reward: BestReward | undefined,
    lang: Language
): { rewardText?: string; claimRewardText?: string } {
    if (!reward || isPercentFigure(reward)) return {};
    const rewardText = wordReward(reward, rewardWordingCopy[lang]);
    return {
        rewardText,
        claimRewardText: isPlanReward(reward) ? undefined : rewardText,
    };
}

/** The regular amount comes from the side the card shows, so an unboosted side explains nothing. */
function shownPromotion(
    context: ResolvedPostPurchaseContext | null,
    amount: string | undefined
): PromotionOffer | undefined {
    const regularReward = context?.promotion?.regular[context.variant];
    const currency = window.FrakSetup?.client?.config?.metadata?.currency;
    return promotionOffer({
        promotion: context?.promotion,
        amount,
        regular: regularReward && formatRewardOrHide(regularReward, currency),
        payoutType: context?.reward?.payoutType,
    });
}

function PromotionLine({
    offer,
    lang,
}: {
    offer: PromotionOffer | undefined;
    lang: Language;
}) {
    if (!offer) return null;
    return (
        <p class={promotionLine}>
            <PromotionText offer={offer} lang={lang} />
        </p>
    );
}

/**
 * Post-purchase card component.
 *
 * Renders an inline card on the merchant's thank-you / order-status page
 * that either congratulates a referee or invites a referrer to share.
 *
 * Fetches referral status and merchant information via two independent
 * RPC calls, then computes the display variant locally.
 *
 * @group components
 *
 * @example
 * Minimal — just show the card:
 * ```html
 * <frak-post-purchase></frak-post-purchase>
 * ```
 *
 * @example
 * With purchase tracking fallback and custom sharing URL:
 * ```html
 * <frak-post-purchase
 *   customer-id="cust_123"
 *   order-id="ord_456"
 *   token="checkout_abc"
 *   sharing-url="https://merchant.com/product/shoes"
 * ></frak-post-purchase>
 * ```
 */
export function PostPurchase({
    customerId,
    orderId,
    token,
    sharingUrl,
    merchantId,
    placement: placementId,
    classname = "",
    variant: forcedVariant,
    badgeText: propBadgeText,
    referrerText: propReferrerText,
    refereeText: propRefereeText,
    ctaText: propCtaText,
    claimCtaText: propClaimCtaText,
    preview,
    previewVariant,
    products,
    rewardKind,
    imageUrl: propImageUrl,
}: PostPurchaseProps) {
    const isPreview = !!preview;
    const { shouldRender, isHidden, isClientReady } = useClientReady();
    const placement = usePlacement(placementId);
    const lang = useLang();

    // Sanitized once (untrusted public-API input), shared by reward selection
    // and the sharing-page click handler below.
    const parsedProducts = useMemo<SharingPageProduct[] | undefined>(
        () => sanitizeSharingProducts(products),
        [products]
    );

    const resolvedRewardKind = resolveRewardKind(
        placement?.rewardKind,
        rewardKind
    );

    useLightDomStyles(
        "frak-post-purchase",
        placementId,
        placement?.components?.postPurchase?.css,
        cssSource,
        sharedBaseCss
    );

    // Kept separate from the resolved context so campaign selection can
    // re-derive from `parsedProducts` without re-issuing the network calls.
    const [fetched, setFetched] = useState<{
        referralStatus: UserReferralStatusType | null;
        merchantInfo: GetMerchantInformationReturnType;
    } | null>(null);
    const [hasFetched, setHasFetched] = useState(false);

    // Fire-and-forget purchase tracking (fallback for Shopify pixel)
    useEffect(() => {
        if (isPreview) return;
        if (!isClientReady || !customerId || !orderId || !token) return;
        trackPurchaseStatus({
            customerId,
            orderId,
            token,
            merchantId,
        }).catch(() => {
            /* dedup handled server-side */
        });
    }, [isPreview, isClientReady, customerId, orderId, token, merchantId]);

    // Fetch referral status + merchant info in parallel, compute variant locally
    useEffect(() => {
        if (isPreview) return;
        if (!isClientReady || hasFetched) return;
        const client = window.FrakSetup?.client;
        if (!client) return;

        Promise.all([
            getUserReferralStatus(client),
            getMerchantInformation(client),
        ])
            .then(([referralStatus, merchantInfo]) => {
                setHasFetched(true);
                setFetched({ referralStatus, merchantInfo });
            })
            .catch((e: unknown) => {
                // Config errors are expected when SDK is not configured — stay hidden
                if (
                    e instanceof FrakRpcError &&
                    e.code === RpcErrorCodes.configError
                ) {
                    setHasFetched(true);
                    return;
                }
                // Transient errors: allow retry on next render
                console.warn("[Frak] Post-purchase context error", e);
            });
    }, [isPreview, isClientReady, hasFetched]);

    // Derived, not fetched: a `products` prop landing after the one-shot fetch
    // still re-picks the campaign.
    const context = useMemo(() => {
        if (!fetched) return null;
        return resolvePostPurchaseContext(
            fetched.referralStatus,
            fetched.merchantInfo,
            window.FrakSetup?.client?.config?.metadata?.currency,
            parsedProducts,
            resolvedRewardKind
        );
    }, [fetched, parsedProducts, resolvedRewardKind]);

    // Impression tracking fires once per (mount, variant) pair after the
    // variant is resolved — so preview-mode views, referrer, and referee
    // renders are each counted separately. Ref instead of state to avoid
    // triggering a re-render on each fire.
    const trackedImpressionVariantRef = useRef<"referrer" | "referee" | null>(
        null
    );

    // Resolve variant and reward. In preview mode we synthesise a variant from
    // the `previewVariant` prop so the card renders without backend data.
    const resolvedVariant =
        forcedVariant ??
        context?.variant ??
        (isPreview ? (previewVariant ?? "referrer") : undefined);
    const resolvedSharingUrl = resolveShareBaseUrl(
        sharingUrl ?? context?.merchantDomain
    );

    const { rewardText, claimRewardText } = useMemo(
        () => wordedRewardTexts(context?.reward, lang),
        [context?.reward, lang]
    );
    const isPlan = isPlanReward(context?.reward);

    const promotion = useMemo(
        () => shownPromotion(context, rewardText),
        [context, rewardText]
    );

    const globalComponents = useGlobalComponents();
    const postPurchaseConfig =
        placement?.components?.postPurchase ?? globalComponents?.postPurchase;

    // Badge renders only when text is provided via prop or placement config.
    const resolvedBadgeText = propBadgeText ?? postPurchaseConfig?.badgeText;

    // Custom illustration: prop wins over placement config; falls back to the
    // built-in gift icon when neither provides one.
    const imageUrl = propImageUrl ?? postPurchaseConfig?.imageUrl;

    const texts = useMemo(() => {
        const defaults = postPurchaseCopy[lang];
        const message =
            resolvedVariant === "referee"
                ? rewardText
                    ? fillRewardPlaceholder(
                          propRefereeText ??
                              postPurchaseConfig?.refereeText ??
                              refereeDefaultText(defaults, isPlan),
                          rewardText
                      )
                    : (propRefereeText ??
                      postPurchaseConfig?.refereeNoRewardText ??
                      defaults.refereeNoRewardText)
                : rewardText
                  ? fillRewardPlaceholder(
                        propReferrerText ??
                            postPurchaseConfig?.referrerText ??
                            referrerDefaultText(defaults, isPlan),
                        rewardText
                    )
                  : (propReferrerText ??
                    postPurchaseConfig?.referrerNoRewardText ??
                    defaults.referrerNoRewardText);

        const cta = rewardText
            ? fillRewardPlaceholder(
                  propCtaText ??
                      postPurchaseConfig?.ctaText ??
                      defaults.ctaText,
                  rewardText
              )
            : (propCtaText ??
              postPurchaseConfig?.ctaNoRewardText ??
              defaults.ctaNoRewardText);

        return { message, cta };
    }, [
        lang,
        resolvedVariant,
        rewardText,
        isPlan,
        postPurchaseConfig,
        propReferrerText,
        propRefereeText,
        propCtaText,
    ]);

    const claim = useRefereeClaim({
        isPreview,
        isClientReady,
        isReferee: resolvedVariant === "referee",
        rewardText: claimRewardText,
        lang,
        propText: propClaimCtaText,
        configText: postPurchaseConfig?.claimCtaText,
    });
    const layout = useFitsBesideGift(!promotion, `${texts.cta}|${claim.show}`);

    useEffect(() => {
        if (!resolvedVariant) return;
        if (trackedImpressionVariantRef.current === resolvedVariant) return;
        // Gate on client readiness for every path (preview included) so the
        // impression isn't "tracked" against an undefined client — which would
        // no-op the event yet still flip the ref, suppressing the real fire
        // once the client is ready.
        if (!isClientReady) return;
        if (!isPreview && (!shouldRender || isHidden)) return;
        if (claim.awaitingSummary) return;
        trackEvent(window.FrakSetup?.client, "post_purchase_impression", {
            placement: placementId,
            variant: resolvedVariant,
            has_reward: Boolean(context?.reward),
        });
        trackedImpressionVariantRef.current = resolvedVariant;
    }, [
        resolvedVariant,
        shouldRender,
        isHidden,
        isClientReady,
        isPreview,
        placementId,
        context?.reward,
        claim.awaitingSummary,
    ]);

    // Click handler — opens the full-page sharing UI. The sharing page
    // already renders a product card section when `products` is provided
    // (see `apps/listener/.../sharing/component/SharingPage`); the
    // post-purchase card uses this flow rather than the modal-flow share
    // because product cards only exist on the full-page surface. Memoised
    // as a whole so the `<button onClick>` ref stays stable across renders
    // and the click-tracking + share call live in one named callback.
    const handleClick = useCallback(() => {
        if (!resolvedVariant) return;
        trackEvent(window.FrakSetup?.client, "post_purchase_clicked", {
            placement: placementId,
            variant: resolvedVariant,
            action: "share",
        });
        openSharingPage("post_purchase", CARD_INTERACTION, placementId, {
            link: resolvedSharingUrl,
            products: parsedProducts,
            checkoutToken: token,
            rewardKind: resolvedRewardKind,
        });
    }, [
        resolvedVariant,
        placementId,
        resolvedSharingUrl,
        parsedProducts,
        token,
        resolvedRewardKind,
    ]);

    // Bail conditions: hide when the resolved variant is missing, or when we're
    // in normal (non-preview) mode and the client/context isn't ready yet.
    if (!resolvedVariant) return null;
    if (
        !isPreview &&
        (!shouldRender || isHidden || !context || claim.awaitingSummary)
    )
        return null;

    const cardClass = [card, layout.fits && sideBySide, classname]
        .filter(Boolean)
        .join(" ");

    return (
        <div className={cardClass}>
            <div class={cardLeft} ref={layout.columnRef}>
                {resolvedBadgeText && (
                    <span class={badge}>{resolvedBadgeText}</span>
                )}
                <p class={message}>{texts.message}</p>
            </div>
            <div class={cardRight}>
                {imageUrl ? (
                    <span class={imageWrapper}>
                        <img src={imageUrl} alt="" class={customImage} />
                    </span>
                ) : (
                    <GiftIcon className={giftIcon} width={80} height={80} />
                )}
            </div>
            <PromotionLine offer={promotion} lang={lang} />
            <div class={actions} ref={layout.actionsRef}>
                <ClaimButton
                    claim={claim}
                    token={token}
                    merchantId={merchantId}
                    placement={placementId}
                    rewardKind={resolvedRewardKind}
                    isPreview={isPreview}
                    isClientReady={isClientReady}
                />
                <button
                    type="button"
                    className={claim.shareClassName}
                    disabled={!isPreview && !isClientReady}
                    onClick={isPreview ? undefined : handleClick}
                >
                    {texts.cta}
                    <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                        className={icon}
                    >
                        <path
                            d="M13.9 11.14C13.99 11.05 14.15 11.11 14.15 11.24V11.64C14.15 13.05 12.63 14.19 10.75 14.19C8.87 14.19 7.34 13.05 7.34 11.64V11.24C7.34 11.11 7.51 11.05 7.59 11.14C8.35 11.93 9.48 12.43 10.75 12.43C12.01 12.43 13.15 11.93 13.9 11.14ZM1.85 9.65C1.85 9.51 2.01 9.44 2.1 9.54C2.85 10.32 3.99 10.82 5.25 10.82C5.52 10.82 5.79 10.8 6.04 10.76C6.26 10.72 6.47 10.88 6.47 11.1V12.17C6.47 12.32 6.37 12.45 6.22 12.48C5.92 12.55 5.59 12.59 5.25 12.59C3.37 12.59 1.85 11.45 1.85 10.04V9.65ZM10.75 6.21C12.63 6.21 14.15 7.35 14.15 8.75C14.15 10.16 12.63 11.3 10.75 11.3C8.87 11.3 7.34 10.16 7.34 8.75C7.34 7.35 8.87 6.21 10.75 6.21ZM1.85 6.85C1.85 6.71 2.01 6.65 2.1 6.74C2.85 7.53 3.99 8.03 5.25 8.03C5.52 8.03 5.79 8 6.04 7.96C6.26 7.92 6.47 8.09 6.47 8.3V9.37C6.47 9.52 6.37 9.65 6.22 9.69C5.92 9.75 5.59 9.79 5.25 9.79C3.37 9.79 1.85 8.65 1.85 7.24V6.85ZM5.25 1.81C7.13 1.81 8.66 2.95 8.66 4.36C8.66 5.76 7.13 6.9 5.25 6.9C3.37 6.9 1.85 5.76 1.85 4.36C1.85 2.95 3.37 1.81 5.25 1.81Z"
                            fill="currentColor"
                        />
                    </svg>
                </button>
                <LogoFrakWithName className={frakLogo} width={42} height={24} />
            </div>
        </div>
    );
}
