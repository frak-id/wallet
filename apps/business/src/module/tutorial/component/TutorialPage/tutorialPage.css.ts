import { vars } from "@frak-labs/design-system/theme";
import { alias, shadow } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

const easeOut = "cubic-bezier(0.23, 1, 0.32, 1)";
const reducedMotion = "(prefers-reduced-motion: reduce)";

export const page = style({
    minHeight: "100dvh",
    padding: `${alias.spacing.xxl} ${alias.spacing.l}`,
    background: vars.surface.background2,
});

export const content = style({
    maxWidth: "1120px",
    marginInline: "auto",
});

export const logo = style({
    display: "block",
    width: "105px",
    height: "40px",
});

export const grid = style({ width: "100%" });

export const card = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.m,
    paddingBottom: alias.spacing.l,
    border: `1px solid ${vars.border.subtle}`,
    textAlign: "left",
    cursor: "pointer",
    transition: `box-shadow 200ms ease-out, transform 150ms ${easeOut}`,
    selectors: {
        "&:hover": { boxShadow: shadow.dialog },
        "&:active": { transform: "scale(0.98)" },
    },
    "@media": { [reducedMotion]: { transition: "none" } },
});

export const video = style({
    display: "block",
    width: "100%",
    height: "auto",
    aspectRatio: "1280 / 800",
    borderRadius: alias.cornerRadius.l,
    background: "#0a0a0a",
});

export const thumb = style({
    position: "relative",
    display: "block",
    overflow: "hidden",
    borderRadius: alias.cornerRadius.l,
});

export const thumbVideo = style([video, { pointerEvents: "none" }]);

export const playBadge = style({
    position: "absolute",
    top: "50%",
    left: "50%",
    width: "64px",
    height: "64px",
    margin: "-32px 0 0 -32px",
    display: "grid",
    placeItems: "center",
    borderRadius: "50%",
    background: vars.surface.elevated,
    color: vars.text.action,
    boxShadow: shadow.overlay,
    transition: `transform 200ms ${easeOut}`,
    selectors: { [`${card}:hover &`]: { transform: "scale(1.08)" } },
    "@media": { [reducedMotion]: { transition: "none" } },
});

export const durationBadge = style({
    position: "absolute",
    right: alias.spacing.s,
    bottom: alias.spacing.s,
    padding: "4px 8px",
    borderRadius: "999px",
    background: "rgba(10, 10, 10, 0.72)",
    color: "#fff",
    fontSize: "12px",
    fontVariantNumeric: "tabular-nums",
});

export const cardText = style({ paddingInline: alias.spacing.s });

export const lightbox = style({
    width: "min(1100px, 92vw)",
    maxWidth: "none",
});
