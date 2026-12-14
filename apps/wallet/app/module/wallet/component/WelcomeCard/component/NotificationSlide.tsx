import { Box } from "@frak-labs/design-system/components/Box";
import { Trans } from "react-i18next";
import * as styles from "../index.css";
import notificationBell from "../notification_bell.webp";
import notificationIcon from "../notification_icon.svg";
import type { NotificationWelcomeSlide } from "../utils/types";
import { SlideText } from "./SlideText";

type NotificationSlideProps = {
    actionI18nKey: NotificationWelcomeSlide["actionI18nKey"];
    title: string;
};

export function NotificationSlide({
    actionI18nKey,
    title,
}: NotificationSlideProps) {
    return (
        <Box className={styles.layoutRow}>
            <Box className={styles.contentArea}>
                <SlideText title={title}>
                    <Box display="flex" alignItems="flex-start" gap="xxs">
                        <img
                            src={notificationIcon}
                            alt=""
                            className={styles.featureIcon}
                        />
                        <span className={styles.slideBody}>
                            <Trans i18nKey={actionI18nKey} />
                        </span>
                    </Box>
                </SlideText>
            </Box>
            <Box className={styles.logosSection}>
                <img
                    src={notificationBell}
                    alt=""
                    className={styles.logosImage}
                />
            </Box>
        </Box>
    );
}
