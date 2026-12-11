import { Card } from "@frak-labs/design-system/components/Card";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { isChristmasPromotion } from "../../../common/utils/promotion";
import type { SharingPromotion, SharingT } from "./types";

/** Explains the boosted headline amount under the card, with the regular one it replaces. */
export function PromotionNotice({
    promotion,
    isTiered,
    t,
}: {
    promotion: SharingPromotion;
    isTiered: boolean;
    t: SharingT;
}) {
    const values = {
        amount: promotion.amount,
        regular: promotion.regular,
        date: promotion.formattedEnd,
        context: isTiered ? "tiered" : undefined,
    };
    return (
        <Card variant="muted" padding="compact">
            <Stack space="xxs">
                <Text variant="bodySmall" weight="semiBold">
                    {isChristmasPromotion(promotion.code)
                        ? t("sharing.promotion.christmasTitle")
                        : t("sharing.promotion.genericTitle")}
                </Text>
                <Text variant="bodySmall" color="secondary">
                    {promotion.multiplier === 2
                        ? t("sharing.promotion.doubled", values)
                        : t("sharing.promotion.multiplied", {
                              ...values,
                              multiplier: promotion.multiplier,
                          })}
                </Text>
            </Stack>
        </Card>
    );
}
