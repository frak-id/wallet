import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { vars } from "../../theme.css";
import { alias, brand, fontSize } from "../../tokens.css";

/** Shared bordered, rounded frame — the single source for the table wrapper's border/radius. */
export const wrapperBorder = style({
    border: `1px solid ${vars.border.subtle}`,
    borderRadius: alias.cornerRadius.m,
});

export const wrapper = style([
    wrapperBorder,
    {
        overflowX: "auto",
        width: "100%",
    },
]);

export const table = style({
    width: "100%",
    borderCollapse: "collapse",
});

/** No frame; still scrolls a table too wide for its container. The margin cancels the outer row spacing. */
export const wrapperPlain = style({
    overflowX: "auto",
    width: "100%",
    marginBlock: `calc(-1 * ${alias.spacing.xs})`,
});

/** No dividers: rows are separated by `xs` of space. */
export const tablePlain = style({
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: `0 ${alias.spacing.xs}`,
    fontVariantNumeric: "tabular-nums",
});

/** Typography is left to the cell's content; columns are `l` apart. */
const plainCell = {
    height: "auto",
    backgroundColor: "transparent",
    fontSize: "inherit",
    lineHeight: "inherit",
    fontWeight: "inherit",
    paddingTop: 0,
    paddingBottom: 0,
    paddingLeft: alias.spacing.l,
    paddingRight: 0,
    boxShadow: "none",
    verticalAlign: "baseline",
    selectors: {
        "&:first-child": { paddingLeft: 0 },
    },
} as const;

const cellVariant = {
    default: {},
    plain: plainCell,
};

const cellAlign = {
    left: { textAlign: "left" },
    center: { textAlign: "center" },
    right: { textAlign: "right" },
} as const;

/** Shrink the column to its widest content. */
const cellHug = {
    true: {
        width: "1%",
        whiteSpace: "nowrap" as const,
    },
};

export const headerCell = recipe({
    base: {
        height: "48px",
        backgroundColor: vars.surface.tertiary,
        fontSize: fontSize.s,
        lineHeight: "22px",
        fontWeight: brand.typography.fontWeight.medium,
        color: vars.text.secondary,
        paddingLeft: alias.spacing.s,
        paddingRight: alias.spacing.s,
        boxShadow: `inset 0 -1px 0 ${vars.border.subtle}`,
    },
    variants: {
        variant: cellVariant,
        align: cellAlign,
        hug: cellHug,
    },
    defaultVariants: {
        variant: "default",
        align: "left",
    },
});

export const cell = recipe({
    base: {
        height: "56px",
        backgroundColor: vars.surface.background,
        fontSize: fontSize.s,
        lineHeight: "22px",
        fontWeight: brand.typography.fontWeight.regular,
        color: vars.text.primary,
        paddingLeft: alias.spacing.s,
        paddingRight: alias.spacing.s,
        boxShadow: `inset 0 -1px 0 ${vars.border.subtle}`,
    },
    variants: {
        variant: cellVariant,
        align: cellAlign,
        hug: cellHug,
        muted: {
            true: {
                color: vars.text.secondary,
            },
        },
    },
    defaultVariants: {
        variant: "default",
        align: "left",
    },
});
