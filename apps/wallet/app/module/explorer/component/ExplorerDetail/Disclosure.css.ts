import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

const easeOut = "cubic-bezier(0.23, 1, 0.32, 1)";
const reducedMotion = "(prefers-reduced-motion: reduce)";

export const trigger = style({
    WebkitTapHighlightColor: "transparent",
    transition: "opacity 150ms ease-out",
    selectors: {
        "&:active": { opacity: 0.6 },
        "&:focus-visible": {
            outline: `2px solid ${vars.text.action}`,
            outlineOffset: -2,
            borderRadius: alias.cornerRadius.s,
        },
    },
    "@media": {
        [reducedMotion]: { transition: "none" },
    },
});

export const trailing = style({
    flexShrink: 0,
});

export const panel = style({
    display: "grid",
    gridTemplateRows: "0fr",
    transition: `grid-template-rows 250ms ${easeOut}`,
    selectors: {
        "&[data-open]": {
            gridTemplateRows: "1fr",
        },
    },
    "@media": {
        [reducedMotion]: { transition: "none" },
    },
});

export const panelInner = style({
    minHeight: 0,
    overflow: "hidden",
    opacity: 0,
    visibility: "hidden",
    transition: `opacity 200ms ${easeOut}, visibility 0s linear 250ms`,
    selectors: {
        [`${panel}[data-open] > &`]: {
            opacity: 1,
            visibility: "visible",
            transition: `opacity 200ms ${easeOut}, visibility 0s`,
        },
    },
    "@media": {
        [reducedMotion]: { transition: "none" },
    },
});

export const chevron = style({
    flexShrink: 0,
    color: vars.icon.tertiary,
    transition: `transform 200ms ${easeOut}`,
    "@media": {
        [reducedMotion]: { transition: "none" },
    },
});

export const chevronOpen = style([chevron, { transform: "rotate(180deg)" }]);
