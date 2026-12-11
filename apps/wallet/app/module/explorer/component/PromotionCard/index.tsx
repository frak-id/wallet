import type { RewardPromotion } from "@frak-labs/core-sdk";
import { Card } from "@frak-labs/design-system/components/Card";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { GiftIcon } from "@frak-labs/design-system/icons";
import { useTranslation } from "react-i18next";
import { promotionHeadline, promotionTitle } from "../../promotionCopy";

type PromotionCardProps = {
    promotion: Pick<RewardPromotion, "code" | "name" | "multiplier">;
    formattedEnd: string;
    /** What the promotion changes for this user, e.g. the doubled cashback. */
    line?: string;
};

/** Kept at the brand description's weight: nothing larger than 14 px, the explanation in secondary grey. */
export function PromotionCard({
    promotion,
    formattedEnd,
    line,
}: PromotionCardProps) {
    const { t } = useTranslation();
    return (
        <Card>
            <Stack space="xxs">
                <Inline space="xxs" alignY="center" wrap={false}>
                    <GiftIcon width={14} height={14} aria-hidden />
                    <Text variant="bodySmall" weight="semiBold" color="primary">
                        {`${promotionTitle(t, promotion)}*`}
                    </Text>
                </Inline>
                <Text variant="bodySmall" weight="medium" color="primary">
                    {promotionHeadline(t, promotion)}
                </Text>
                {line && (
                    <Text variant="bodySmall" color="secondary">
                        {line}
                    </Text>
                )}
                <Text variant="caption" color="secondary">
                    {`*${t("explorer.promotion.validUntil", { date: formattedEnd })}`}
                </Text>
            </Stack>
        </Card>
    );
}
