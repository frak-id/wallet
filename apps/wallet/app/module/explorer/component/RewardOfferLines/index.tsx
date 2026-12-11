import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import type { RewardOffer } from "../../rewardOffer";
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
                    {t("explorer.offer.purchase", { amount: purchase.amount })}
                    <Regular
                        amount={regular?.purchase?.amount}
                        boosted={purchase.amount}
                    />
                    {!share && suffix && ` - ${suffix}`}
                </Text>
            )}
            {share && (
                <Text variant={size} weight="medium">
                    {t("explorer.detail.rewardPerReferral", {
                        amount: share.amount,
                    })}
                    <Regular
                        amount={regular?.share?.amount}
                        boosted={share.amount}
                    />
                    {suffix && ` - ${suffix}`}
                </Text>
            )}
        </Stack>
    );
}
