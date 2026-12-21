import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { merchant } from "@/data/merchant";

const { palette } = merchant;

export const inert = style({ pointerEvents: "none" });

export const back = style({
    display: "inline-flex",
    alignItems: "center",
    gap: alias.spacing.xs,
    alignSelf: "flex-start",
    padding: 0,
    border: 0,
    background: "none",
    color: vars.text.action,
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
});

export const brandHeader = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xs,
    padding: alias.spacing.m,
    borderRadius: alias.cornerRadius.l,
    background: `linear-gradient(150deg, ${palette.action}, ${palette.dark})`,
    color: palette.white,
});

export const wordmark = style({
    display: "block",
    width: 92,
    height: 34,
});

export const pitch = style({
    margin: 0,
    fontSize: 17,
    fontWeight: 600,
    lineHeight: 1.3,
});

export const chips = style({
    display: "flex",
    gap: alias.spacing.s,
    margin: `0 -${alias.spacing.m}`,
    padding: `0 ${alias.spacing.m}`,
    overflowX: "auto",
    scrollbarWidth: "none",
    selectors: { "&::-webkit-scrollbar": { display: "none" } },
});

export const chip = recipe({
    base: {
        flexShrink: 0,
        padding: "8px 14px",
        borderRadius: alias.cornerRadius.full,
        border: `1px solid ${vars.border.default}`,
        font: "inherit",
        fontSize: 14,
        fontWeight: 500,
        whiteSpace: "nowrap",
        cursor: "pointer",
    },
    variants: {
        active: {
            true: {
                borderColor: palette.brand,
                background: palette.brand,
                color: palette.white,
            },
            false: {
                background: vars.surface.elevated,
                color: vars.text.primary,
            },
        },
    },
});

export const grid = style({
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: alias.spacing.s,
    margin: 0,
    padding: 0,
    listStyle: "none",
});

export const item = style({ display: "flex" });

export const card = style({
    display: "flex",
    flexDirection: "column",
    flex: 1,
    gap: alias.spacing.xs,
    minWidth: 0,
    padding: alias.spacing.s,
    border: 0,
    borderRadius: alias.cornerRadius.l,
    background: vars.surface.elevated,
    color: "inherit",
    font: "inherit",
    textAlign: "left",
    cursor: "pointer",
    selectors: { "&:disabled": { cursor: "default" } },
});

export const coverFrame = style({
    position: "relative",
    display: "block",
    width: "100%",
    aspectRatio: "2 / 3",
    borderRadius: 3,
    overflow: "hidden",
    boxShadow: "0 4px 12px rgba(40, 20, 10, 0.22)",
});

export const sharedChip = style({
    position: "absolute",
    top: 6,
    left: 6,
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "3px 8px 3px 6px",
    borderRadius: alias.cornerRadius.full,
    background: "rgba(20, 16, 15, 0.82)",
    color: palette.white,
    fontSize: 11,
    fontWeight: 600,
});

export const title = style({
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    lineHeight: 1.3,
});

export const rewardRow = style({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: alias.spacing.xs,
    marginTop: "auto",
});
