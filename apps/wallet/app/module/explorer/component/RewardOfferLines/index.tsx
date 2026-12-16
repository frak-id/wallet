import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import { planAmount } from "../../planAmount";
import type { PurchaseOffer, RewardOffer, ShareOffer } from "../../rewardOffer";
import * as styles from "./index.css";

type RewardOfferLinesProps = {
    offer: RewardOffer;
    size: "body" | "bodySmall";
    /** Appended to the last line, e.g. the campaign end date. */
    suffix?: string;
};

export function hasRewardOfferLines(offer: RewardOffer): boolean {
    return !!(offer.purchase || offer.share);
}

function Suffix({ text }: { text?: string }) {
    if (!text) return null;
    return (
        <>
            <span className={styles.separator}>{"\u00a0- "}</span>
            <span className={styles.suffix}>{text}</span>
        </>
    );
}

function Regular({ amount, boosted }: { amount?: string; boosted: string }) {
    if (!amount || amount === boosted) return null;
    return <del className={styles.regular}>{amount}</del>;
}

export function RewardOfferLines({
    offer,
    size,
    suffix,
}: RewardOfferLinesProps) {
    const { t } = useTranslation();
    const { purchase, share } = offer;
    const regular = offer.promotion?.regular;
    if (!purchase && !share) return null;

    return (
        <Stack space="xxs">
            {purchase && (
                <Text variant={size} weight="medium" color="success">
                    {t(purchaseKey(purchase), {
                        amount: planAmount(t, purchase.amount, purchase),
                    })}
                    <Regular
                        amount={regular?.purchase?.amount}
                        boosted={purchase.amount}
                    />
                    {!share && <Suffix text={suffix} />}
                </Text>
            )}
            {share && (
                <Text variant={size} weight="medium">
                    {t(shareKey(share), {
                        amount: planAmount(t, share.amount, share),
                    })}
                    <Regular
                        amount={regular?.share?.amount}
                        boosted={share.amount}
                    />
                    <Suffix text={suffix} />
                </Text>
            )}
        </Stack>
    );
}

function shareKey({ isPlan, percent }: ShareOffer) {
    if (!isPlan) return "explorer.detail.rewardPerReferral";
    return percent
        ? "explorer.detail.rewardPerReferralPlanPercent"
        : "explorer.detail.rewardPerReferralPlan";
}

function purchaseKey({ isPlan, percent }: PurchaseOffer) {
    if (!isPlan) return "explorer.offer.purchase";
    return percent
        ? "explorer.offer.purchasePlanPercent"
        : "explorer.offer.purchasePlan";
}
