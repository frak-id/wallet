import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const scroller = style({
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    overscrollBehaviorY: "contain",
    padding: `0 ${alias.spacing.m}`,
});

export const identity = style({
    position: "relative",
    zIndex: 1,
    paddingBottom: alias.spacing.s,
    display: "flex",
    gap: alias.spacing.m,
    alignItems: "flex-end",
});

export const cover = style({
    flexShrink: 0,
    width: 112,
    aspectRatio: "2 / 3",
    borderRadius: 4,
    overflow: "hidden",
    boxShadow: "0 6px 14px rgba(40, 20, 10, 0.28)",
});

export const title = style({ margin: 0 });

export const rewardRows = style({
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: 0,
    listStyle: "none",
});

export const rewardRow = style({
    display: "flex",
    alignItems: "center",
    gap: alias.spacing.s,
    padding: `${alias.spacing.s} 0`,
    selectors: {
        "&:not(:last-child)": {
            borderBottom: `1px solid ${vars.border.subtle}`,
        },
    },
});

export const rewardIcon = style({
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 32,
    height: 32,
    borderRadius: "50%",
    background: vars.surface.background2,
    color: vars.icon.action,
});

export const footer = style({
    flexShrink: 0,
    padding: `${alias.spacing.s} ${alias.spacing.m} 0`,
});
