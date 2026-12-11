import { vars } from "@frak-labs/design-system/theme";
import { alias, fontSize } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const layout = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.m,
    width: "100%",
    color: vars.text.primary,
    textAlign: "left",
});

export const multiplier = style({
    flexShrink: 0,
    fontSize: fontSize["5xl"],
    fontWeight: 700,
    lineHeight: 1,
    color: vars.text.action,
});

export const text = style({
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xxs,
});

export const chevron = style({ flexShrink: 0, opacity: 0.6 });
