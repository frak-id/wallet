import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { merchant } from "@/data/merchant";

const { palette } = merchant;

export const header = style({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
});

export const title = style({ margin: 0 });

const card = style({
    display: "flex",
    flexDirection: "column",
    width: "100%",
    padding: 0,
    border: 0,
    borderRadius: alias.cornerRadius.l,
    backgroundColor: vars.surface.elevated,
    color: "inherit",
    font: "inherit",
    textAlign: "left",
    overflow: "hidden",
});

export const brandCard = style([card, { cursor: "default" }]);

export const superCard = style([
    card,
    {
        cursor: "pointer",
        boxShadow: `0 0 0 1.5px ${palette.accent}, 0 14px 32px rgba(109, 2, 2, 0.22)`,
    },
]);

export const hero = style({
    position: "relative",
    display: "block",
    width: "100%",
    overflow: "visible",
    backgroundColor: vars.surface.disabled,
});

export const brandHero = style({
    display: "block",
    width: "100%",
    aspectRatio: "361 / 158.5",
    overflow: "hidden",
});

export const superHero = style({
    position: "relative",
    display: "block",
    width: "100%",
    height: 236,
    overflow: "hidden",
    background: `radial-gradient(circle at 50% 108%, ${palette.accent} 0%, rgba(252, 185, 13, 0) 62%), linear-gradient(160deg, ${palette.action} 0%, ${palette.dark} 100%)`,
});

export const fan = style({
    position: "absolute",
    left: "50%",
    bottom: -22,
    width: 0,
    height: 0,
});

const coverWidth = 116;

export const fanCover = style({
    position: "absolute",
    left: -coverWidth / 2,
    bottom: 0,
    width: coverWidth,
    aspectRatio: "2 / 3",
    transformOrigin: "50% 165%",
    borderRadius: 3,
    boxShadow: "0 8px 18px rgba(30, 4, 2, 0.45)",
});

export const logoCutout = style({
    position: "absolute",
    zIndex: 1,
    color: vars.surface.elevated,
    pointerEvents: "none",
});

export const logo = style({
    position: "absolute",
    left: alias.spacing.m,
    zIndex: 1,
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    borderRadius: "50%",
    border: `1px solid ${vars.border.default}`,
    background: palette.white,
});

export const brandMark = style({
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    fontFamily: "ui-serif, Georgia, serif",
    fontWeight: 700,
    fontSize: 20,
    lineHeight: 1,
});

export const body = style({
    display: "flex",
    flexDirection: "column",
    gap: 1,
    padding: alias.spacing.m,
});

export const superBody = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.m,
    padding: `22px ${alias.spacing.m} ${alias.spacing.m}`,
});

export const cta = style({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: alias.spacing.xs,
    width: "100%",
    minHeight: 48,
    borderRadius: alias.cornerRadius.full,
    backgroundColor: vars.surface.primary,
    color: vars.text.onAction,
    fontSize: 15,
    fontWeight: 600,
});
