import type { RewardPromotion } from "@frak-labs/core-sdk";
import { Card } from "@frak-labs/design-system/components/Card";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useTranslation } from "react-i18next";
import { promotionHeadline, promotionTitle } from "../../promotionCopy";

type PromotionCardProps = {
    promotion: Pick<RewardPromotion, "code" | "multiplier">;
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
                <Text variant="bodySmall" weight="semiBold" color="primary">
                    {`${promotionTitle(t, promotion)}*`}
                </Text>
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
