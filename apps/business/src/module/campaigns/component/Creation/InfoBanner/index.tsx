import { Text } from "@frak-labs/design-system/components/Text";
import {
    ExclamationFilledIcon,
    InfoIcon,
} from "@frak-labs/design-system/icons";
import type { ReactNode } from "react";
import * as styles from "./infoBanner.css";

type InfoBannerProps = {
    /** `info` (default, blue) or `error` (red) tone. */
    tone?: "info" | "error";
    /** Value of `data-tour`, so a guided-tour step can point at this banner. */
    dataTour?: string;
    children: ReactNode;
};

/**
 * Bar used across the campaign wizard steps: an icon followed by the message.
 * `info` is the light-blue informational tone; `error` switches to the red
 * feedback tone for failures (e.g. a publish that could not complete).
 */
export function InfoBanner({
    tone = "info",
    dataTour,
    children,
}: InfoBannerProps) {
    const isError = tone === "error";
    return (
        // Error banners appear in response to a failed action, so they must be
        // announced rather than silently added to the page.
        <div
            role={isError ? "alert" : undefined}
            className={isError ? styles.bannerError : styles.banner}
            data-tour={dataTour}
        >
            {isError ? (
                <ExclamationFilledIcon
                    width={20}
                    height={20}
                    className={styles.iconError}
                />
            ) : (
                <InfoIcon width={20} height={20} className={styles.icon} />
            )}
            <Text variant="bodySmall" color="primary">
                {children}
            </Text>
        </div>
    );
}
