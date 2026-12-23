import { keyframes, style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { merchant } from "@/data/merchant";
import { fonts } from "@/shell/device.css";

export const palette = merchant.palette;

/** Fraunces (self-hosted) stands in for lisez's commercial Recoleta. */
export const serif = '"Fraunces", Georgia, "Times New Roman", serif';

/** Fills the browser viewport; content scrolls inside `scroll`. */
export const screen = style({
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    background: palette.background,
    color: palette.text,
    fontFamily: fonts.inter,
    fontSize: 14,
    lineHeight: 1.45,
    WebkitFontSmoothing: "antialiased",
});

export const scroll = style({
    position: "relative",
    flex: 1,
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "none",
    selectors: { "&::-webkit-scrollbar": { display: "none" } },
});

export const heading = style({
    margin: 0,
    fontFamily: serif,
    fontWeight: 600,
    lineHeight: 1.2,
    color: palette.text,
});

export const pressable = style({
    WebkitTapHighlightColor: "transparent",
    cursor: "pointer",
    transition: "transform 120ms ease, opacity 120ms ease",
    selectors: {
        "&:active": { transform: "scale(0.98)", opacity: 0.85 },
    },
});

/** lisez's dark-red uppercase buttons. */
export const button = recipe({
    base: [
        pressable,
        {
            appearance: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            height: 44,
            padding: "0 14px",
            borderRadius: 2,
            fontFamily: "inherit",
            fontSize: 11.5,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
        },
    ],
    variants: {
        tone: {
            solid: {
                border: `1px solid ${palette.brand}`,
                background: palette.brand,
                color: palette.white,
            },
            outline: {
                border: `1px solid ${palette.brand}`,
                background: "transparent",
                color: palette.brand,
            },
        },
        size: {
            regular: {},
            small: { height: 36, fontSize: 10.5, padding: "0 10px" },
        },
    },
    defaultVariants: { tone: "solid", size: "regular" },
});

export const linkButton = style([
    pressable,
    {
        appearance: "none",
        padding: "0 0 2px",
        border: 0,
        borderBottom: `1px solid ${palette.brand}`,
        background: "transparent",
        color: palette.brand,
        fontFamily: "inherit",
        fontSize: 13,
    },
]);

const hintPulse = keyframes({
    "0%": { boxShadow: "0 0 0 0 rgba(169, 16, 13, 0.32)" },
    "70%": { boxShadow: "0 0 0 10px rgba(169, 16, 13, 0)" },
    "100%": { boxShadow: "0 0 0 0 rgba(169, 16, 13, 0)" },
});

/** Draws the presenter's eye to the primary action once the screen has settled. */
export const hint = style({
    animation: `${hintPulse} 1.8s ease-out 1.5s infinite`,
});
