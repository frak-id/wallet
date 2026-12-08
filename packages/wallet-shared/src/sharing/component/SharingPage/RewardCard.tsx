import type { RewardAmountParts } from "@frak-labs/core-sdk/rewards";
import { Skeleton } from "@frak-labs/design-system/components/Skeleton";
import { CardBackground } from "@frak-labs/design-system/icons";
import { MerchantLogo } from "../MerchantLogo";
import * as styles from "./sharingPage.css";
import {
    hasPlanBreakdown,
    noRewardContext,
    planContext,
    type SharingMerchant,
    type SharingReward,
    type SharingT,
} from "./types";

/**
 * The hero "credit card": headline reward, tagline and merchant logo, with the
 * loading skeletons and the tiered / product-scoped copy variants.
 */
export function RewardCard({
    merchant,
    reward,
    t,
}: {
    merchant: SharingMerchant;
    reward: SharingReward;
    t: SharingT;
}) {
    const isLoading = reward.status === "loading";
    const isEmpty = reward.status === "empty";
    const isPlan = hasPlanBreakdown(reward);
    const isTiered =
        reward.status === "ready" && reward.payoutType === "tiered";
    const amountPrefix = amountPrefixKey(reward);
    const isProductScoped =
        reward.status === "ready" && reward.isProductScoped === true;
    const emptyContext = isEmpty ? noRewardContext : undefined;
    const isTaglineLoading =
        isLoading || (reward.status === "ready" && reward.provisional === true);
    const tagline2Context = isPlan
        ? planContext
        : isProductScoped
          ? { context: "product" }
          : emptyContext;

    return (
        <section className={styles.creditCard}>
            <CardBackground className={styles.creditCardBg} />
            <div className={styles.creditCardContent}>
                <div className={styles.creditCardTop}>
                    <div className={styles.creditCardAmountColumn}>
                        {amountPrefix && (
                            <span className={styles.creditCardUpTo}>
                                {t(amountPrefix)}
                            </span>
                        )}
                        <span
                            className={
                                isEmpty
                                    ? styles.creditCardAmountEmpty
                                    : styles.creditCardAmount
                            }
                        >
                            <CardAmount
                                isLoading={isLoading}
                                isEmpty={isEmpty}
                                amount={t(
                                    "sdk.sharingPage.card.amount",
                                    emptyContext
                                )}
                                parts={
                                    reward.status === "ready"
                                        ? reward.parts
                                        : undefined
                                }
                            />
                        </span>
                    </div>
                    {!isEmpty && (
                        <span className={styles.creditCardLabel}>
                            {t("sdk.sharingPage.card.label")}
                        </span>
                    )}
                </div>
                <div className={styles.creditCardBottom}>
                    <span className={styles.creditCardBottomText}>
                        <CardTagline
                            isRewardLoading={isTaglineLoading}
                            text={t(
                                "sdk.sharingPage.card.tagline1",
                                isTiered && !isPlan
                                    ? { context: "tiered" }
                                    : emptyContext
                            )}
                        />
                        <br />
                        <CardTagline
                            isRewardLoading={isTaglineLoading}
                            text={t(
                                "sdk.sharingPage.card.tagline2",
                                tagline2Context
                            )}
                        />
                    </span>
                    <MerchantLogo
                        src={merchant.logoUrl}
                        alt={merchant.name}
                        className={styles.creditCardLogo}
                    />
                </div>
            </div>
        </section>
    );
}

/** The label above the amount: "From" for a plan floor, "Up to" for a ceiling, none otherwise. */
function amountPrefixKey(
    reward: SharingReward
): "sdk.sharingPage.card.from" | "sdk.sharingPage.card.upTo" | undefined {
    if (reward.status !== "ready") return undefined;
    if (reward.from) return "sdk.sharingPage.card.from";
    return reward.upTo || reward.payoutType === "tiered"
        ? "sdk.sharingPage.card.upTo"
        : undefined;
}

/** The headline amount slot: loading skeleton, reward-free phrase, or the amount. */
function CardAmount({
    isLoading,
    isEmpty,
    amount,
    parts,
}: {
    isLoading: boolean;
    isEmpty: boolean;
    amount: string;
    parts?: RewardAmountParts;
}) {
    if (isLoading) {
        return <Skeleton variant="rect" width={90} height={36} />;
    }
    if (isEmpty) return <>{amount}</>;
    return <CreditCardAmount amount={amount} parts={parts} />;
}

/** A single credit-card tagline line, skeletonized while the reward loads. */
function CardTagline({
    isRewardLoading,
    text,
}: {
    isRewardLoading: boolean;
    text: string;
}) {
    if (isRewardLoading) {
        return <Skeleton variant="text" width={70} height={14} />;
    }
    return <>{text}</>;
}

/**
 * Render the headline amount, styling the trailing unit (currency symbol or `%`)
 * smaller than the integer. `amount` is the fallback for a host-seeded headline,
 * which has no `parts` behind it and is URL-supplied (attacker-controllable), so
 * it is printed whole rather than parsed.
 */
export function CreditCardAmount({
    amount,
    parts,
}: {
    amount: string;
    parts?: RewardAmountParts;
}) {
    if (!parts) return <>{amount}</>;

    if (parts.unitPosition === "prefix") {
        return (
            <>
                <span className={styles.creditCardCurrency}>{parts.unit}</span>
                {parts.integer}
                {parts.decimals && (
                    <span className={styles.creditCardCurrency}>
                        {parts.decimals}
                    </span>
                )}
            </>
        );
    }

    return (
        <>
            {parts.integer}
            <span className={styles.creditCardCurrency}>
                {parts.decimals}
                {parts.unit}
            </span>
        </>
    );
}
