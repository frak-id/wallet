import { tablet } from "@frak-labs/design-system/breakpoints";
import { vars } from "@frak-labs/design-system/theme";
import { alias, easing, transition } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import {
    focusRing,
    focusRingInset,
} from "@/module/common/styles/interaction.css";

export const header = style({
    position: "fixed",
    top: 0,
    left: "64px",
    right: 0,
    zIndex: 1,
    height: "70px",
    padding: `0 ${alias.spacing.s}`,
    background: vars.surface.background,
    borderBottom: `1px solid ${vars.border.subtle}`,
    "@media": {
        [`screen and (min-width: ${tablet}px)`]: {
            left: "240px",
            padding: `0 ${alias.spacing.l}`,
        },
    },
});

export const headerInner = style({
    height: "100%",
});

export const headerLeft = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.s,
    minWidth: 0,
    flexShrink: 1,
    overflow: "hidden",
});

export const headerRight = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.s,
    flexShrink: 0,
    "@media": {
        [`screen and (min-width: ${tablet}px)`]: {
            gap: alias.spacing.l,
        },
    },
});

export const breadcrumb = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.xs,
    minWidth: 0,
});

// A phone header has room for the current page only; the sidebar already leads back up.
export const breadcrumbLink = style([
    focusRingInset,
    {
        display: "none",
        alignItems: "center",
        flexShrink: 0,
        whiteSpace: "nowrap",
        padding: `${alias.spacing.xxs} ${alias.spacing.s}`,
        borderRadius: alias.cornerRadius.m,
        color: vars.text.tertiary,
        textDecoration: "none",
        transition: `background ${transition.fast} ${easing.default}, color ${transition.fast} ${easing.default}`,
        "@media": {
            [`screen and (min-width: ${tablet}px)`]: {
                display: "inline-flex",
            },
            "(hover: hover)": {
                selectors: {
                    "&:hover": {
                        background: vars.surface.muted,
                    },
                },
            },
        },
    },
]);

export const breadcrumbSeparator = style({
    display: "none",
    flexShrink: 0,
    color: vars.text.tertiary,
    "@media": {
        [`screen and (min-width: ${tablet}px)`]: {
            display: "inline",
        },
    },
});

// The only crumb that shrinks: it still wraps between words, and a word too long for the header ends with an ellipsis.
export const breadcrumbCurrent = style({
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    overflowWrap: "normal",
    color: vars.text.primary,
    padding: `${alias.spacing.xxs} ${alias.spacing.s}`,
});

export const actionGroup = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.xs,
    "@media": {
        [`screen and (min-width: ${tablet}px)`]: {
            gap: alias.spacing.m,
        },
    },
});

export const demoModeLink = style([
    focusRing,
    {
        display: "inline-flex",
        textDecoration: "none",
        borderRadius: alias.cornerRadius.full,
    },
]);

// Stacked on `actionGroup` at equal specificity, so this rule wins: `flex`, not
// `block`, or the group stops being a flex container.
export const hideOnMobile = style({
    display: "none",
    "@media": {
        [`screen and (min-width: ${tablet}px)`]: {
            display: "flex",
        },
    },
});
