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

/** The multiplier in the user's language: "2", "1,5". */
export function formatMultiplier(multiplier: number, locale: string): string {
    return new Intl.NumberFormat(locale).format(multiplier);
}

export function promotionHeadline(
    t: TFunction,
    { multiplier }: PromotionLabel
): string {
    return multiplier === 2
        ? t("explorer.promotion.doubled")
        : t("explorer.promotion.multiplied", { multiplier });
}
