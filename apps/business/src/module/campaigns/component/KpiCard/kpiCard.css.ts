import { vars } from "@frak-labs/design-system/theme";
import { brand } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

// Lets the KPI Card shrink inside the `repeat(N, minmax(0,1fr))` grid; the DS
// Card supplies surface/radius/padding.
export const cell = style({
    minWidth: 0,
    containerType: "inline-size",
});

// Sized to the card, not the window: the grid's column count changes with width, so a card can be narrow on a wide screen.
export const amount = style({
    fontSize: ["32px", "clamp(18px, 25cqi, 32px)"],
    lineHeight: "40px",
    fontWeight: brand.typography.fontWeight.semiBold,
    color: vars.text.primary,
    fontVariantNumeric: "tabular-nums",
});

export const amountEmpty = style([amount, { color: vars.text.disabled }]);

export const hint = style({
    color: vars.text.disabled,
    fontStyle: "italic",
});
