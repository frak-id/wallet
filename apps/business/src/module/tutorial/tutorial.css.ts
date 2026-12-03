import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const page = style({
    minHeight: "100dvh",
    padding: `${alias.spacing.xxl} ${alias.spacing.l}`,
    background: vars.surface.background2,
});

export const content = style({
    maxWidth: "1120px",
    marginInline: "auto",
});

export const section = style({ width: "100%" });

export const video = style({
    display: "block",
    width: "100%",
    height: "auto",
    aspectRatio: "1280 / 800",
    borderRadius: alias.cornerRadius.l,
    background: "#0a0a0a",
});

// Same black as the recorded Shopify admin frame, so the bezel merges with it and hides whatever corners each scene has.
export const bezel = style({
    width: "100%",
    padding: alias.spacing.xs,
    borderRadius: alias.cornerRadius.l,
    background: "#0a0a0a",
});

// Bezel radius minus its padding, so both curves stay concentric.
export const bezelVideo = style([
    video,
    { borderRadius: alias.cornerRadius.s },
]);
