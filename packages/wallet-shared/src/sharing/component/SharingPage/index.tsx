import { Text } from "@frak-labs/design-system/components/Text";
import { clsx } from "clsx";
import { useId, useRef } from "react";
import { ExternalLink } from "../../../common/component/ExternalLink";
import { PostShareConfirmation } from "../PostShareConfirmation";
import { containerChromeless, overlay, overlayChromeless } from "../shared.css";
import { useOverlayBehaviour } from "../useOverlayBehaviour";
import { Faq } from "./Faq";
import { Footer } from "./Footer";
import { PageHeader } from "./PageHeader";
import { ProductList } from "./ProductCard";
import { PromotionNotice } from "./PromotionNotice";
import { RewardCard } from "./RewardCard";
import { Steps } from "./Steps";
import * as styles from "./sharingPage.css";
import {
    isChromeless,
    noRewardContext,
    renderableProducts,
    type SharingPageProps,
} from "./types";

export type {
    SharingActions,
    SharingChrome,
    SharingMerchant,
    SharingPageProps,
    SharingProducts,
    SharingReward,
    SharingShareState,
    SharingT,
} from "./types";

/**
 * The sharing page, in both of its screens. Presentation only: every decision is
 * made by `useSharingPageController` and arrives here already resolved.
 */
export function SharingPage({
    merchant,
    view,
    chrome,
    // `sharingLink` is deliberately not read here: the CTAs' enabled state is
    // `share.canAct`, which also covers a host servicing them with its own link.
    installUrl,
    reward,
    products,
    share,
    actions,
    t,
}: SharingPageProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const chromeless = isChromeless(chrome);

    // off when a host owns dismissal, and on the confirmation screen, which
    // installs its own document-level Escape handler
    useOverlayBehaviour({
        enabled: !chromeless && view === "share",
        onDismiss: actions.onDismiss,
        containerRef,
    });

    if (view === "confirmation") {
        return (
            <PostShareConfirmation
                installUrl={installUrl}
                merchant={merchant}
                reward={reward}
                t={t}
                chrome={chrome}
                onDismiss={actions.onConfirmationDismiss}
                onShareAgain={actions.onShareAgain}
                onInstall={actions.onInstall}
            />
        );
    }

    const backdropDismiss = chromeless ? undefined : actions.onDismiss;

    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: dismissal has a keyboard equivalent in `useOverlayBehaviour`'s document-level Escape listener, not a per-element handler — the backdrop is never focusable.
        <div
            className={clsx(overlay, chromeless && overlayChromeless)}
            onClick={backdropDismiss}
        >
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: onClick only stops the backdrop's dismiss-on-click from firing; same rationale as the backdrop above. */}
            <div
                ref={containerRef}
                className={clsx(
                    styles.container,
                    chromeless && containerChromeless
                )}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
            >
                {!chromeless && (
                    <PageHeader
                        merchant={merchant}
                        t={t}
                        onDismiss={actions.onDismiss}
                    />
                )}

                <main className={styles.main}>
                    <RewardCard merchant={merchant} reward={reward} t={t} />

                    {reward.status === "ready" && reward.promotion && (
                        <PromotionNotice
                            promotion={reward.promotion}
                            isTiered={reward.payoutType === "tiered"}
                            t={t}
                        />
                    )}

                    <section className={styles.rewardCard}>
                        <Text as="h2" variant="heading2" id={titleId}>
                            {t("sdk.sharingPage.reward.title")}
                        </Text>
                        <Text variant="bodySmall" color="secondary">
                            {t(
                                "sdk.sharingPage.reward.tagline",
                                reward.status === "empty"
                                    ? noRewardContext
                                    : undefined
                            )}
                        </Text>
                    </section>

                    {products && renderableProducts(products).length > 0 && (
                        <ProductList products={products} t={t} />
                    )}

                    <Steps reward={reward} t={t} />

                    <Faq reward={reward} t={t} />

                    <nav className={styles.legalLinks}>
                        <ExternalLink
                            href="https://frak.id/support"
                            className={styles.legalLink}
                        >
                            {t("sdk.sharingPage.legal.help")}
                        </ExternalLink>
                        <ExternalLink
                            href="https://frak.id/privacy"
                            className={styles.legalLink}
                        >
                            {t("sdk.sharingPage.legal.privacy")}
                        </ExternalLink>
                        <ExternalLink
                            href="https://frak.id/terms"
                            className={styles.legalLink}
                        >
                            {t("sdk.sharingPage.legal.terms")}
                        </ExternalLink>
                    </nav>
                </main>

                <Footer share={share} actions={actions} t={t} />
            </div>
        </div>
    );
}
