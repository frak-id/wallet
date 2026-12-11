import type { RewardPromotion } from "@frak-labs/core-sdk";
import { isChristmasPromotion } from "@frak-labs/wallet-shared/common/utils/promotion";
import type { TFunction } from "i18next";

type PromotionLabel = Pick<RewardPromotion, "code" | "multiplier">;

export function promotionTitle(
    t: TFunction,
    promotion: PromotionLabel
): string {
    return isChristmasPromotion(promotion.code)
        ? t("explorer.promotion.christmasTitle")
        : t("explorer.promotion.genericTitle");
}

export function promotionHeadline(
    t: TFunction,
    { multiplier }: PromotionLabel
): string {
    return multiplier === 2
        ? t("explorer.promotion.doubled")
        : t("explorer.promotion.multiplied", { multiplier });
}
