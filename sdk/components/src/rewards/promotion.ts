import type { Language } from "@frak-labs/core-sdk";
import {
    formatPromotionEnd,
    isChristmasPromotion,
} from "@frak-labs/core-sdk/rewards";
import { promotionCopy } from "@/i18n/promotion";
import type { PromotionOffer } from "./promotionOffer";

/** The notice's title and explanation; the backend name is internal, so only the code picks the title. */
export function promotionNotice(
    { promotion, amount, regular, isTiered }: PromotionOffer,
    lang: Language
): { title: string; text: string } {
    const copy = promotionCopy[lang];
    const kind = promotion.multiplier === 2 ? "doubled" : "multiplied";
    const text = copy[isTiered ? (`${kind}Tiered` as const) : kind]
        .replace(
            "{MULTIPLIER}",
            new Intl.NumberFormat(lang).format(promotion.multiplier)
        )
        .replace("{REWARD}", amount)
        .replace("{REGULAR}", regular)
        .replace("{DATE}", formatPromotionEnd(promotion.endsAt, lang));
    return {
        title: isChristmasPromotion(promotion.code)
            ? copy.christmasTitle
            : copy.genericTitle,
        text,
    };
}
