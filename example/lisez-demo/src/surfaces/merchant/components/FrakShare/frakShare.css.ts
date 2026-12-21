import { style } from "@vanilla-extract/css";
import { palette, pressable } from "../page.css";

export const block = style({
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 8,
    padding: 12,
    borderRadius: 8,
    background: palette.white,
    border: `1px solid ${palette.line}`,
});

export const head = style({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
});

export const gift = style({ display: "block", flexShrink: 0 });

export const logo = style({ display: "block", color: "#000" });

export const badge = style({
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "4px 8px",
    borderRadius: 4,
    background: "#fff534",
    color: "#000",
    fontSize: 11,
    fontWeight: 600,
    lineHeight: "13px",
});

export const message = style({
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    lineHeight: "19px",
    color: "#000",
});

export const cta = style([
    pressable,
    {
        appearance: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        width: "100%",
        height: 36,
        padding: "0 8px",
        border: 0,
        borderRadius: 100,
        background: "#000",
        color: "#fff",
        fontFamily: "inherit",
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
    },
]);

export const ctaIcon = style({ flexShrink: 0 });

export const compact = style([
    pressable,
    {
        appearance: "none",
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        height: 48,
        padding: "0 14px",
        border: `1px solid ${palette.line}`,
        borderRadius: 2,
        background: palette.white,
        color: "#000",
        fontFamily: "inherit",
        fontSize: 13,
        fontWeight: 600,
        textAlign: "left",
    },
]);

export const compactGift = style({ flexShrink: 0 });

export const compactLogo = style({ marginLeft: "auto", flexShrink: 0 });
