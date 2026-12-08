import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import type { ReactNode } from "react";
import * as styles from "./campaign-details-sheet.css";

/** Label on the left, value on the right, hairline-separated rows. */
export function DefinitionRow({
    label,
    hint,
    children,
}: {
    label: string;
    /** Muted caption under the label. */
    hint?: string;
    children: ReactNode;
}) {
    const title = (
        <Text as="span" variant="bodySmall" color="secondary">
            {label}
        </Text>
    );
    return (
        <div className={styles.definitionRow}>
            {hint ? (
                <Stack space="xxs">
                    {title}
                    <Text as="span" variant="caption" color="tertiary">
                        {hint}
                    </Text>
                </Stack>
            ) : (
                title
            )}
            <div className={styles.definitionValue}>{children}</div>
        </div>
    );
}

export function ValueText({ children }: { children: ReactNode }) {
    return (
        <Text as="span" variant="bodySmall" weight="medium">
            {children}
        </Text>
    );
}
