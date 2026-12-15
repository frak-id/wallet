import type { Language } from "@frak-labs/core-sdk";
import { promotionNotice } from "./promotion";
import type { PromotionOffer } from "./promotionOffer";

/** The notice as one run of text, its title in bold, for a surface that places it inside its own paragraph. */
export function PromotionText({
    offer,
    lang,
}: {
    offer: PromotionOffer;
    lang: Language;
}) {
    const { title, text } = promotionNotice(offer, lang);
    return (
        <>
            <strong>{title}</strong> {text}
        </>
    );
}
