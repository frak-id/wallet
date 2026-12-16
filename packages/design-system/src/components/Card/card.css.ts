import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { vars } from "../../theme.css";
import { alias, shadow } from "../../tokens.css";

export const card = recipe({
    base: {
        overflow: "hidden",
    },
    variants: {
        radius: {
            s: { borderRadius: alias.cornerRadius.s },
            m: { borderRadius: alias.cornerRadius.m },
            l: { borderRadius: alias.cornerRadius.l },
        },
        variant: {
            elevated: {
                backgroundColor: vars.surface.elevated,
            },
            muted: {
                backgroundColor: vars.surface.muted,
            },
            secondary: {
                backgroundColor: vars.surface.secondary,
            },
            tertiary: {
                backgroundColor: vars.surface.tertiary,
            },
        },
        // Declared after `variant` so its background wins over the surface one.
        tone: {
            error: {
                backgroundColor: vars.surface.error,
            },
        },
        padding: {
            none: { padding: "0" },
            compact: { padding: alias.spacing.s },
            default: { padding: alias.spacing.m },
            cell: {
                paddingBlock: alias.spacing.s,
                paddingInline: alias.spacing.m,
            },
        },
        // `border.focus` vanishes on a white card, so the ring uses the action colour.
        selected: {
            true: {
                outline: `1.5px solid ${vars.text.action}`,
                outlineOffset: "-1.5px",
            },
        },
        // A whole card that opens something: lifts on hover, presses in on click.
        interactive: {
            true: {
                border: `1px solid ${vars.border.subtle}`,
                cursor: "pointer",
                transition:
                    "box-shadow 200ms ease-out, transform 150ms cubic-bezier(0.23, 1, 0.32, 1)",
                selectors: {
                    "&:hover": { boxShadow: shadow.dialog },
                    "&:active": { transform: "scale(0.98)" },
                },
                "@media": {
                    "(prefers-reduced-motion: reduce)": { transition: "none" },
                },
            },
        },
        // A borderless whole card that opens something, among borderless cards: presses in on tap.
        pressable: {
            true: {
                cursor: "pointer",
                transition: "transform 150ms cubic-bezier(0.23, 1, 0.32, 1)",
                selectors: {
                    "&:active": { transform: "scale(0.98)" },
                },
                "@media": {
                    "(prefers-reduced-motion: reduce)": { transition: "none" },
                },
            },
        },
    },
    defaultVariants: {
        radius: "l",
        variant: "elevated",
        padding: "default",
    },
});

export const cardHeader = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xxs,
    paddingBottom: alias.spacing.m,
});
