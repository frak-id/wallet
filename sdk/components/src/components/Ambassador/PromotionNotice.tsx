import type { Language } from "@frak-labs/core-sdk";
import { promotionNotice } from "@/rewards/promotion";
import type { PromotionOffer } from "@/rewards/promotionOffer";
import { promotion, promotionText, promotionTitle } from "./Ambassador.css";

/** Explains a reward boosted by a Frak promotion: the brand's own amount and the last day. */
export function PromotionNotice({
    offer,
    lang,
}: {
    offer: PromotionOffer | undefined;
    lang: Language;
}) {
    if (!offer) return null;
    const { title, text } = promotionNotice(offer, lang);
    return (
        <div class={`${promotion} frak-ambassador__promotion`}>
            <p class={`${promotionTitle} frak-ambassador__promotion-title`}>
                {title}
            </p>
            <p class={`${promotionText} frak-ambassador__promotion-text`}>
                {text}
            </p>
        </div>
    );
}
