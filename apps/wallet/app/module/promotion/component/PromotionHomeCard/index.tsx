import { Box } from "@frak-labs/design-system/components/Box";
import { card } from "@frak-labs/design-system/components/Card";
import { Text } from "@frak-labs/design-system/components/Text";
import { ChevronRightIcon } from "@frak-labs/design-system/icons";
import { trackEvent } from "@frak-labs/wallet-shared";
import { formatPromotionEnd } from "@frak-labs/wallet-shared/common/utils/promotion";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useLivePromotion } from "@/module/explorer/hook/useLivePromotion";
import {
    formatMultiplier,
    promotionHeadline,
    promotionTitle,
} from "@/module/explorer/promotionCopy";
import * as styles from "./index.css";

/** Wallet-home reminder of a live Frak promotion, leading to the brands it boosts. */
export function PromotionHomeCard() {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const promotion = useLivePromotion();
    if (!promotion) return null;
    const multiplier = formatMultiplier(promotion.multiplier, i18n.language);

    const openExplorer = () => {
        trackEvent("promotion_home_card_clicked", { code: promotion.code });
        void navigate({ to: "/explorer" });
    };

    return (
        <Box
            as="button"
            type="button"
            className={`${card({ pressable: true })} ${styles.layout}`}
            onClick={openExplorer}
        >
            <span className={styles.multiplier} aria-hidden>
                {`×${multiplier}`}
            </span>
            <span className={styles.text}>
                <Text
                    as="span"
                    variant="bodySmall"
                    weight="semiBold"
                    color="secondary"
                >
                    {promotionTitle(t, promotion)}
                </Text>
                <Text as="span" variant="body" weight="semiBold">
                    {promotionHeadline(t, promotion)}
                </Text>
                <Text as="span" variant="caption" color="secondary">
                    {t("wallet.promotion.homeLine", {
                        date: formatPromotionEnd(
                            promotion.endsAt,
                            i18n.language
                        ),
                    })}
                </Text>
            </span>
            <ChevronRightIcon
                width={20}
                height={20}
                className={styles.chevron}
                aria-hidden
            />
        </Box>
    );
}
