import { Box } from "@frak-labs/design-system/components/Box";
import { Button } from "@frak-labs/design-system/components/Button";
import { Text } from "@frak-labs/design-system/components/Text";
import { trackEvent } from "@frak-labs/wallet-shared";
import { formatPromotionEnd } from "@frak-labs/wallet-shared/common/utils/promotion";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useConfettiBurst } from "@/module/common/hook/useConfettiBurst";
import {
    celebrationActions,
    celebrationAmount,
    celebrationBody,
    celebrationScreen,
} from "@/module/common/styles/celebration.css";
import type { LivePromotion } from "@/module/explorer/hook/useLivePromotion";
import {
    formatMultiplier,
    promotionHeadline,
    promotionTitle,
} from "@/module/explorer/promotionCopy";
import { modalStore } from "@/module/stores/modalStore";

/** The full-screen announcement of a live Frak promotion, with the way to the brands it boosts. */
export function PromotionLaunchModal({
    promotion,
    onClose,
}: {
    promotion: LivePromotion;
    onClose: () => void;
}) {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const multiplier = formatMultiplier(promotion.multiplier, i18n.language);
    useConfettiBurst();

    const openExplorer = () => {
        trackEvent("promotion_screen_closed", {
            code: promotion.code,
            action: "explorer",
        });
        modalStore.getState().dismissAll();
        void navigate({ to: "/explorer" });
    };
    const close = () => {
        trackEvent("promotion_screen_closed", {
            code: promotion.code,
            action: "close",
        });
        onClose();
    };

    return (
        <Box className={celebrationScreen}>
            <Box className={celebrationBody}>
                <Text variant="bodySmall" weight="semiBold" color="secondary">
                    {promotionTitle(t, promotion)}
                </Text>
                <Text variant="display1" as="p" className={celebrationAmount}>
                    {`×${multiplier}`}
                </Text>
                <Text variant="heading1" as="h2">
                    {promotionHeadline(t, promotion)}
                </Text>
                <Text color="secondary">
                    {t("wallet.promotion.launch.description", {
                        context:
                            promotion.multiplier === 2
                                ? "doubled"
                                : "multiplied",
                        multiplier,
                        date: formatPromotionEnd(
                            promotion.endsAt,
                            i18n.language
                        ),
                    })}
                </Text>
            </Box>
            <Box className={celebrationActions}>
                <Button onClick={openExplorer}>
                    {t("wallet.promotion.launch.cta")}
                </Button>
                <Button variant="secondary" onClick={close}>
                    {t("wallet.promotion.launch.close")}
                </Button>
            </Box>
        </Box>
    );
}
