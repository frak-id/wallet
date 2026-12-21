import { style } from "@vanilla-extract/css";
import { palette, pressable } from "../page.css";

export const bar = style({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    height: 58,
    padding: "0 6px 0 12px",
    background: palette.dark,
    color: palette.white,
});

export const iconButton = style([
    pressable,
    {
        display: "grid",
        placeItems: "center",
        height: 40,
        minWidth: 40,
        padding: 0,
        border: 0,
        background: "transparent",
        color: "inherit",
    },
]);

export const logo = style({
    flex: 1,
    height: 40,
    maxWidth: 74,
    marginLeft: 8,
    marginRight: "auto",
});

export const actions = style({
    display: "flex",
    alignItems: "center",
});

export const dividedButton = style([
    iconButton,
    { borderLeft: "1px solid rgba(255, 255, 255, 0.85)" },
]);

export const searchStrip = style({
    padding: "4px 14px 14px",
    borderBottom: `1px solid ${palette.line}`,
});

export const search = style({
    display: "flex",
    alignItems: "center",
    gap: 14,
    height: 58,
    padding: "0 16px",
    borderRadius: 2,
    background: palette.white,
    color: "#5a5a8a",
    fontSize: 15,
});

export const searchIcon = style({ flexShrink: 0, color: palette.dark });
