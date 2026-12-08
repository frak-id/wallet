import { Box } from "@frak-labs/design-system/components/Box";
import type { ReactNode } from "react";

/** Filler content for layout stories. */
export function Swatch({ children }: { children?: ReactNode }) {
    return (
        <Box
            backgroundColor="secondary"
            borderRadius="xs"
            padding="xs"
            color="action"
        >
            {children ?? "▪"}
        </Box>
    );
}
