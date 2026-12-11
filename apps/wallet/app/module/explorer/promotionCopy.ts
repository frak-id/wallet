import type { RewardPromotion } from "@frak-labs/core-sdk";
import type { TFunction } from "i18next";

type PromotionLabel = Pick<RewardPromotion, "code" | "name" | "multiplier">;

export function promotionTitle(
    t: TFunction,
    promotion: PromotionLabel
): string {
    return promotion.code.startsWith("CHRISTMAS")
        ? t("explorer.promotion.christmasTitle")
        : promotion.name;
}

export function promotionHeadline(
    t: TFunction,
    { multiplier }: PromotionLabel
): string {
    return multiplier === 2
        ? t("explorer.promotion.doubled")
        : t("explorer.promotion.multiplied", { multiplier });
}
