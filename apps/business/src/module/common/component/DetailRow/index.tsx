import { Spread } from "@frak-labs/design-system/components/Spread";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import type { ReactNode } from "react";
import * as styles from "./detail-row.css";

type DetailRowProps = {
    label: ReactNode;
    /** Muted caption under the label; the row grows like a `tall` one. */
    hint?: ReactNode;
    /** Value cell — a `DetailValue`, or custom node (icon + value, stacked lines…). */
    children: ReactNode;
    /** Stacked/multi-line rows grow with vertical padding instead of a fixed height. */
    tall?: boolean;
};

/**
 * Read-only key → value row: secondary label on the left, right-aligned value on
 * the right. Shared by the campaign validation summary and the billing settings
 * summary (Figma `@ Cell details`).
 */
export function DetailRow({ label, hint, children, tall }: DetailRowProps) {
    const title = (
        <Text variant="bodySmall" weight="medium" color="secondary">
            {label}
        </Text>
    );
    return (
        <Spread
            space="m"
            className={tall || hint ? styles.rowTall : styles.row}
        >
            {hint ? (
                <Stack space="xxs">
                    {title}
                    <Text variant="caption" weight="medium" color="tertiary">
                        {hint}
                    </Text>
                </Stack>
            ) : (
                title
            )}
            {children}
        </Spread>
    );
}

type DetailValueProps = {
    children: ReactNode;
    /** Render the disabled "—" placeholder tone for empty values. */
    muted?: boolean;
};

/** Right-aligned value text. `muted` renders the disabled placeholder tone. */
export function DetailValue({ children, muted }: DetailValueProps) {
    return (
        <Text
            variant="bodySmall"
            weight="medium"
            color={muted ? "disabled" : undefined}
            align="right"
        >
            {children}
        </Text>
    );
}

/** A value with a muted caption under it; put it in a `tall` row. */
export function DetailValueWithHint({
    children,
    hint,
}: {
    children: ReactNode;
    hint: ReactNode;
}) {
    return (
        <Stack space="xxs" align="right">
            <DetailValue>{children}</DetailValue>
            <Text
                variant="caption"
                weight="medium"
                color="tertiary"
                align="right"
            >
                {hint}
            </Text>
        </Stack>
    );
}
