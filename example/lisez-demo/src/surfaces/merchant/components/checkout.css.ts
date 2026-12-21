import { style } from "@vanilla-extract/css";
import { palette, serif } from "./page.css";

/* Checkout and confirmation pages: white cards on lisez's beige page. */

export const main = style({
    display: "flex",
    flexDirection: "column",
    gap: 14,
    padding: "18px 14px 28px",
});

export const title = style({
    margin: 0,
    fontFamily: serif,
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.2,
});

export const box = style({
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: 16,
    borderRadius: 8,
    background: palette.white,
});

export const sectionTitle = style({
    margin: 0,
    fontFamily: serif,
    fontSize: 17,
    fontWeight: 600,
});

export const small = style({ fontSize: 12.5, opacity: 0.72 });
