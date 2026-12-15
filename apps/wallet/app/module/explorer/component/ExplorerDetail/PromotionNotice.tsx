import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { OfferPromotion, RewardOffer } from "../../rewardOffer";
import { PromotionCard } from "../PromotionCard";

function boostedLine(
    t: TFunction,
    offer: RewardOffer,
    promotion: OfferPromotion,
    merchantName: string
): string | undefined {
    const { purchase, share } = offer;
    const { regular } = promotion;
    if (
        purchase &&
        regular.purchase &&
        purchase.amount !== regular.purchase.amount
    ) {
        const key =
            purchase.source === "welcome"
                ? "explorer.promotion.welcome"
                : "explorer.promotion.purchase";
        return t(key, {
            name: merchantName,
            amount: purchase.amount,
            regular: regular.purchase.amount,
        });
    }
    if (share && regular.share && share.amount !== regular.share.amount) {
        return t("explorer.promotion.share", {
            amount: share.amount,
            regular: regular.share.amount,
        });
    }
    return undefined;
}

export function PromotionNotice({
    offer,
    merchantName,
}: {
    offer: RewardOffer;
    merchantName: string;
}) {
    const { t } = useTranslation();
    const { promotion } = offer;
    if (!promotion) return null;
    return (
        <PromotionCard
            promotion={promotion}
            formattedEnd={promotion.formattedEnd}
            line={boostedLine(t, offer, promotion, merchantName)}
        />
    );
}
