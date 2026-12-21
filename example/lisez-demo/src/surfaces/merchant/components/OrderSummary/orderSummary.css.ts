import { style } from "@vanilla-extract/css";
import { palette } from "../page.css";

export const summary = style({
    display: "flex",
    flexDirection: "column",
    gap: 14,
});

export const line = style({
    display: "flex",
    alignItems: "center",
    gap: 14,
});

export const thumb = style({
    position: "relative",
    flexShrink: 0,
    width: 48,
    aspectRatio: "2 / 3",
});

export const qty = style({
    position: "absolute",
    top: -7,
    right: -8,
    minWidth: 20,
    height: 20,
    padding: "0 6px",
    borderRadius: 10,
    background: palette.brand,
    color: palette.white,
    fontSize: 11,
    fontWeight: 600,
    lineHeight: "20px",
    textAlign: "center",
});

export const lineText = style({
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 2,
});

export const lineTitle = style({ fontWeight: 600 });

export const totals = style({
    display: "flex",
    flexDirection: "column",
    gap: 8,
    paddingTop: 12,
    borderTop: `1px solid ${palette.line}`,
});

export const row = style({
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
});

export const grandTotal = style([
    row,
    { fontSize: 17, fontWeight: 700, color: palette.brand },
]);
