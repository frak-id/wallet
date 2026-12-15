import type { GameResult } from "@frak-labs/backend-elysia/domain/game/schemas";
import { Box } from "@frak-labs/design-system/components/Box";
import { Button } from "@frak-labs/design-system/components/Button";
import { Text } from "@frak-labs/design-system/components/Text";
import { trackEvent } from "@frak-labs/wallet-shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useConfettiBurst } from "@/module/common/hook/useConfettiBurst";
import {
    celebrationActions,
    celebrationAmount,
    celebrationBody,
    celebrationScreen,
} from "@/module/common/styles/celebration.css";
import { maybeAskForReview } from "@/module/common/utils/maybeAskForReview";
import { formatGameAmount } from "@/module/game/utils/formatGameAmount";
import { modalStore } from "@/module/stores/modalStore";

/** The full-screen celebration of a confirmed win, with the way to the prize. */
export function GameWinModal({
    result,
    onClose,
}: {
    result: GameResult;
    onClose: () => void;
}) {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const gameId = result.game.id;
    const prize = formatGameAmount(result.game.prizeAmount, i18n.language);
    useConfettiBurst();
    useEffect(() => () => maybeAskForReview("game_win"), []);

    const seePrize = () => {
        trackEvent("game_win_screen_closed", {
            game_id: gameId,
            action: "history",
        });
        modalStore.getState().dismissAll();
        void navigate({ to: "/history" });
    };
    const close = () => {
        trackEvent("game_win_screen_closed", {
            game_id: gameId,
            action: "close",
        });
        onClose();
    };

    return (
        <Box className={celebrationScreen}>
            <Box className={celebrationBody}>
                <Text variant="display1" as="p" className={celebrationAmount}>
                    {prize}
                </Text>
                <Text variant="heading1" as="h2">
                    {t("game.win.title")}
                </Text>
                <Text color="secondary">
                    {t("game.win.description", { prize })}
                </Text>
            </Box>
            <Box className={celebrationActions}>
                <Button onClick={seePrize}>{t("game.win.cta")}</Button>
                <Button variant="secondary" onClick={close}>
                    {t("game.win.close")}
                </Button>
            </Box>
        </Box>
    );
}
