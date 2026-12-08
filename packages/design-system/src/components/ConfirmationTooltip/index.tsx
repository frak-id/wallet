import clsx from "clsx";
import type { ReactNode } from "react";

import { ProgressCheckIconAnimated } from "../../icons/ProgressCheckIconAnimated";
import { Box } from "../Box";
import { Inline } from "../Inline";
import { Text } from "../Text";
import {
    confirmationTooltipIcon,
    confirmationTooltipLabel,
    confirmationTooltipPill,
    confirmationTooltipPillExiting,
} from "./confirmationTooltip.css";

type ConfirmationTooltipProps = {
    children: ReactNode;
    icon?: ReactNode;
    /**
     * When true, plays the 200ms exit animation. The caller is responsible
     * for unmounting the component once the exit animation has completed.
     */
    isLeaving?: boolean;
    className?: string;
};

/** Dark pill with a check icon that confirms an action, such as a copied link. */
export function ConfirmationTooltip({
    children,
    icon = <ProgressCheckIconAnimated />,
    isLeaving = false,
    className,
}: ConfirmationTooltipProps) {
    return (
        <Box
            role="status"
            aria-live="polite"
            // Half the one-line height: a full radius turns a wrapped pill into a lozenge
            borderRadius="xl"
            className={clsx(
                confirmationTooltipPill,
                isLeaving && confirmationTooltipPillExiting,
                className
            )}
        >
            <Inline
                space="xs"
                align="center"
                alignY="top"
                paddingX="l"
                paddingY="s"
                wrap={false}
            >
                <Box as="span" className={confirmationTooltipIcon}>
                    {icon}
                </Box>
                <Text
                    variant="bodySmall"
                    weight="medium"
                    color="onAction"
                    className={confirmationTooltipLabel}
                >
                    {children}
                </Text>
            </Inline>
        </Box>
    );
}
