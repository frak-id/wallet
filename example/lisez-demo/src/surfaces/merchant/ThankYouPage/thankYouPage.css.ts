import { style } from "@vanilla-extract/css";
import { palette } from "../components/page.css";

export const head = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 6,
    textAlign: "center",
});

export const headCheck = style({
    display: "grid",
    placeItems: "center",
    width: 52,
    height: 52,
    borderRadius: "50%",
    background: palette.brand,
    color: palette.white,
});

export const orderNumber = style({ fontWeight: 700, color: palette.brand });

export const info = style({
    display: "flex",
    flexDirection: "column",
    gap: 2,
    fontSize: 14,
});

export const infoLabel = style({
    fontSize: 11.5,
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: palette.brand,
});
