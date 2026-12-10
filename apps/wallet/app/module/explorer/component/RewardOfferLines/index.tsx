import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import type { RewardOffer } from "../../rewardOffer";

type RewardOfferLinesProps = {
    offer: RewardOffer;
    size: "body" | "bodySmall";
    /** Appended to the last line, e.g. the campaign end date. */
    suffix?: string;
};

export function hasRewardOfferLines(offer: RewardOffer): boolean {
    return !!(offer.purchase || offer.share);
}

export function RewardOfferLines({
    offer,
    size,
    suffix,
}: RewardOfferLinesProps) {
    const { t } = useTranslation();
    const { purchase, share } = offer;
    if (!purchase && !share) return null;

    return (
        <Stack space="xxs">
            {purchase && (
                <Text variant={size} weight="medium" color="success">
                    {t("explorer.offer.purchase", { amount: purchase.amount })}
                    {!share && suffix && ` - ${suffix}`}
                </Text>
            )}
            {share && (
                <Text variant={size} weight="medium">
                    {t("explorer.detail.rewardPerReferral", {
                        amount: share.amount,
                    })}
                    {suffix && ` - ${suffix}`}
                </Text>
            )}
        </Stack>
    );
}
