import { style } from "@vanilla-extract/css";
import { heading, palette, pressable, serif } from "../components/page.css";

export const hero = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 10,
    padding: "28px 20px 24px",
    background: palette.brand,
    color: palette.white,
    textAlign: "center",
});

export const heroTitle = style([
    heading,
    { fontSize: 29, fontWeight: 500, color: palette.white },
]);

export const heroText = style({
    margin: 0,
    fontFamily: serif,
    fontSize: 17,
    fontStyle: "italic",
    opacity: 0.95,
});

export const heroArt = style([
    pressable,
    {
        appearance: "none",
        display: "block",
        width: "78%",
        aspectRatio: "4 / 5",
        marginTop: 8,
        padding: 0,
        border: 0,
        borderRadius: 4,
        overflow: "hidden",
        background: "transparent",
    },
]);

export const section = style({ padding: "26px 0 6px" });

export const sectionTitle = style([
    heading,
    { padding: "0 16px 14px", fontSize: 22 },
]);

export const rail = style({
    display: "flex",
    gap: 14,
    padding: "0 16px 8px",
    overflowX: "auto",
    scrollbarWidth: "none",
    selectors: { "&::-webkit-scrollbar": { display: "none" } },
});

export const card = style({
    flex: "0 0 128px",
    display: "flex",
    flexDirection: "column",
    gap: 3,
});

export const cover = style([
    pressable,
    {
        position: "relative",
        appearance: "none",
        display: "block",
        width: "100%",
        aspectRatio: "2 / 3",
        marginBottom: 8,
        padding: 0,
        border: 0,
        background: "transparent",
        boxShadow: "0 4px 12px rgba(93, 73, 57, 0.22)",
    },
]);

export const rank = style({
    position: "absolute",
    top: -8,
    left: -8,
    display: "grid",
    placeItems: "center",
    width: 26,
    height: 26,
    borderRadius: "50%",
    background: palette.accent,
    color: palette.text,
    fontFamily: serif,
    fontSize: 13,
    fontWeight: 700,
});

export const author = style({ fontSize: 12, opacity: 0.8 });

export const imprint = style({
    fontSize: 11.5,
    fontWeight: 700,
    color: palette.brand,
});

export const bookTitle = style({
    flex: 1,
    marginBottom: 4,
    fontFamily: serif,
    fontSize: 14,
    fontWeight: 600,
    lineHeight: 1.25,
});

export const price = style({ fontSize: 13, fontWeight: 600 });

export const newsletter = style({
    display: "flex",
    flexDirection: "column",
    gap: 12,
    margin: "26px 14px 30px",
    padding: "22px 18px",
    borderRadius: 8,
    background: palette.white,
});

export const newsletterTitle = style([heading, { fontSize: 22 }]);

export const newsletterText = style({ margin: 0 });

export const input = style({
    padding: "13px 14px",
    border: `1px solid ${palette.line}`,
    borderRadius: 2,
    background: palette.background,
    opacity: 0.85,
});

export const footer = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 14,
    padding: "28px 20px 34px",
    background: palette.brand,
    color: palette.white,
    textAlign: "center",
});

export const footerLogo = style({ width: 72, height: 44 });

export const footerLinks = style({
    display: "flex",
    flexDirection: "column",
    gap: 8,
    fontSize: 13,
});

export const footerPrice = style({
    margin: 0,
    fontFamily: serif,
    fontSize: 16,
    lineHeight: 1.3,
});

export const copyright = style({ margin: 0, fontSize: 11.5, opacity: 0.8 });
