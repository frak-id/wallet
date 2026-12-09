import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { focusRing, interactive } from "@/module/common/styles/interaction.css";

/** Lay the radio options out in a wrapping row (DS RadioGroup is column). */
export const group = style({
    flexDirection: "row",
    flexWrap: "wrap",
    gap: alias.spacing.m,
});

export const option = style([
    interactive,
    focusRing,
    {
        display: "flex",
        alignItems: "center",
        gap: alias.spacing.m,
        // Fixed ~205px slot keeps two-up rows (language) compact and
        // left-aligned instead of spreading across the full card width.
        flex: "0 1 205px",
        minWidth: 0,
        padding: alias.spacing.m,
        borderRadius: alias.cornerRadius.l,
        cursor: "pointer",
        selectors: {
            "&:hover": { backgroundColor: vars.surface.muted },
        },
    },
]);

/** Stretch options to share the row equally (currency: 3 across), wrapping before one gets narrower than its label. */
export const optionFill = style({
    flex: "1 0 0",
    minWidth: "max-content",
});

export const content = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.xs,
    minWidth: 0,
});

export const icon = style({
    display: "inline-flex",
    flexShrink: 0,
});
