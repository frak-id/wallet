import { textStyles } from "@frak-labs/design-system/components/Text/styles";
import { vars } from "@frak-labs/design-system/theme";
import { alias, brand, fontSize } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";

// Below 400px the slide text tightens so it holds in the 150px card.
const compact = "screen and (max-width: 399px)";

export const cardAction = style({
    display: "block",
    width: "100%",
    height: "100%",
    padding: 0,
    border: 0,
    background: "none",
    color: "inherit",
    font: "inherit",
    textAlign: "inherit",
    cursor: "pointer",
    outline: "none",
});

// Fills its slide: the slider stretches every slide to the tallest one.
export const cardContainer = style({
    height: "100%",
    overflow: "hidden",
    borderRadius: alias.cornerRadius.l,
    position: "relative",
    selectors: {
        // The card's overflow clips its button's outline, so the card wears the platform ring.
        [`&:has(> ${cardAction}:focus-visible)`]: {
            outline: ["auto", "-webkit-focus-ring-color auto 1px"],
        },
    },
});

// The card's action button sits under it, so the region grows down and left, where a
// near-miss would navigate. Up and right leave the card and hit nothing.
export const dismissButton = style({
    position: "absolute",
    top: alias.spacing.xs,
    right: alias.spacing.xs,
    zIndex: 1,
    selectors: {
        "&::after": {
            top: 0,
            left: "auto",
            right: 0,
            transform: "none",
        },
    },
});

export const slider = recipe({
    variants: {
        mode: {
            multiple: {
                display: "flex",
                gap: alias.spacing.xs,
                overflowX: "auto",
                scrollSnapType: "x mandatory",
                overscrollBehaviorX: "contain",
                scrollbarWidth: "none",
                touchAction: "pan-x pan-y pinch-zoom",
                WebkitOverflowScrolling: "touch",
                // Full bleed: extend through the parent's lateral padding so
                // adjacent cards peek symmetrically and the carousel runs
                // edge-to-edge of the screen (no white border on either side).
                marginLeft: `calc(-1 * ${alias.spacing.m})`,
                marginRight: `calc(-1 * ${alias.spacing.m})`,
                paddingLeft: alias.spacing.m,
                paddingRight: alias.spacing.m,
                scrollPaddingLeft: alias.spacing.m,
                scrollPaddingRight: alias.spacing.m,
                selectors: {
                    "&::-webkit-scrollbar": {
                        display: "none",
                    },
                },
            },
            single: {
                display: "flex",
                overflow: "hidden",
                touchAction: "auto",
            },
        },
    },
});

export const slide = recipe({
    variants: {
        mode: {
            multiple: {
                // Match the width of the surrounding blocks (Balance, Earnings).
                // Adjacent cards peek through the slider's lateral breakout zone.
                flex: "0 0 100%",
                overflow: "hidden",
                borderRadius: alias.cornerRadius.l,
                scrollSnapAlign: "center",
                scrollSnapStop: "always",
            },
            single: {
                flex: "1 1 100%",
                overflow: "hidden",
                borderRadius: alias.cornerRadius.l,
            },
        },
    },
});

export const layoutRow = style({
    display: "flex",
    flexDirection: "row",
    width: "100%",
    height: "100%",
    minHeight: "150px",
});

export const contentArea = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xxs,
    padding: alias.spacing.m,
    flex: "1 1 70%",
});

// Each line takes its text row and the spacer row under it (see slideText).
export const slideLine = style({
    // Its content becomes a flex item, so it keeps its own line height, not the page's 16px.
    display: "flex",
    flexDirection: "column",
    gridRow: "span 2",
    selectors: { "&:last-child": { gridRow: "auto" } },
});

export const checkItem = style({
    display: "flex",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: alias.spacing.xxs,
});

export const checkItemIcon = style({
    display: "flex",
    width: "12px",
    height: "12px",
    flexShrink: 0,
    marginTop: "3px",
    "@media": { [compact]: { marginTop: "2px" } },
});

export const logosSection = style({
    flex: "0 0 30%",
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
});

// Out of flow so the picture covers the row without setting its height; the text does.
export const logosImage = style({
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
});

export const slideText = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xxs,
    "@media": {
        // Spacer rows capped by a percentage count as zero when the card sizes itself,
        // then share the height left over; a px gap would grow the card instead.
        [compact]: {
            display: "grid",
            flex: "1 1 auto",
            gap: 0,
            alignContent: "start",
            gridTemplateRows: `auto minmax(0, min(${alias.spacing.s}, 100%))`,
            gridAutoRows: `auto minmax(0, min(${alias.spacing.xs}, 100%))`,
        },
    },
});

// Raw elements on Text's own styles: its variants have no fluid size or tighter leading.
export const slideTitle = style([
    slideLine,
    textStyles.body,
    {
        fontWeight: brand.typography.fontWeight.semiBold,
        "@media": {
            [compact]: {
                fontSize: `clamp(${fontSize.s}, 4.4vw, ${fontSize.m})`,
                lineHeight: 1.25,
            },
        },
    },
]);

export const slideBody = style([
    textStyles.caption,
    {
        color: vars.text.secondary,
        "@media": {
            [compact]: {
                fontSize: `clamp(11px, 3.4vw, ${fontSize.xs})`,
                lineHeight: 1.35,
            },
        },
    },
]);

export const featureIcon = style({
    width: "12px",
    height: "20px",
    flexShrink: 0,
    "@media": { [compact]: { height: "16px" } },
});
