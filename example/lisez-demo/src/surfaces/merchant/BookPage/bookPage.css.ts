import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { heading, palette, serif } from "../components/page.css";

export const crumbs = style({
    display: "flex",
    gap: 6,
    padding: "10px 16px 0",
    fontSize: 13,
    whiteSpace: "nowrap",
    overflow: "hidden",
});

export const crumb = style({
    "::before": { content: '"•"', marginRight: 6 },
});

export const crumbLast = style([
    crumb,
    { overflow: "hidden", textOverflow: "ellipsis" },
]);

export const intro = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 8,
    padding: "10px 16px 0",
});

export const title = style([heading, { fontSize: 25 }]);

export const chip = style({
    padding: "5px 10px",
    border: `1px solid ${palette.text}`,
    borderRadius: 4,
    fontSize: 12.5,
});

export const stage = style({
    position: "relative",
    display: "flex",
    justifyContent: "center",
    padding: "12px 0 10px",
});

export const swoosh = style({
    position: "absolute",
    top: 6,
    left: 0,
    width: 76,
    height: 150,
});

export const cover = style({ width: 128, aspectRatio: "2 / 3" });

export const sticker = style({
    position: "absolute",
    bottom: 2,
    left: "calc(50% - 106px)",
    width: 64,
    height: 64,
});

export const actionRow = style({
    display: "flex",
    alignItems: "stretch",
    justifyContent: "center",
    gap: 10,
    padding: "4px 14px 8px",
});

export const favorites = style({
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    width: 104,
    padding: 10,
    borderRadius: 8,
    background: palette.white,
    fontSize: 13,
    lineHeight: 1.25,
    textAlign: "center",
});

export const favoritesIcon = style({ color: palette.brand });

export const meta = style({
    display: "flex",
    flexDirection: "column",
    gap: 6,
    padding: "18px 16px 4px",
    fontSize: 14,
});

export const imprint = style({
    fontSize: 15,
    fontWeight: 700,
    color: palette.brand,
});

export const author = style({ fontWeight: 600, fontSize: 16 });

export const reacted = style({ opacity: 0.72 });

export const prize = style({
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    padding: "5px 10px",
    borderRadius: 4,
    background: palette.accent,
    fontSize: 12.5,
    fontWeight: 600,
});

export const summaryBlock = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 10,
    padding: "16px 16px 22px",
    fontSize: 15,
    lineHeight: 1.55,
});

export const summary = style({
    margin: 0,
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 5,
    overflow: "hidden",
});

export const summaryOpen = style({ margin: 0 });

export const formats = style({
    display: "flex",
    flexDirection: "column",
    gap: 10,
    margin: "0 14px",
    padding: 14,
    borderRadius: 8,
    background: palette.white,
});

export const format = recipe({
    base: {
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "14px 16px",
        border: "1px solid transparent",
        borderRadius: 6,
        background: palette.background,
    },
    variants: {
        selected: {
            true: { background: palette.white, borderColor: palette.brand },
        },
    },
});

export const formatIcon = style({ flexShrink: 0, color: palette.brand });

export const formatText = style({
    flex: 1,
    display: "flex",
    flexDirection: "column",
});

export const formatPrice = style({
    fontFamily: serif,
    fontSize: 19,
    fontWeight: 700,
});

export const bookmark = style({
    alignSelf: "flex-start",
    marginTop: -14,
    color: palette.brand,
});

export const tech = style({ padding: "26px 14px 30px" });

export const techTitle = style([
    heading,
    { padding: "0 2px 14px", fontSize: 20 },
]);

export const techList = style({
    margin: 0,
    padding: "4px 16px",
    borderRadius: 8,
    background: palette.white,
});

export const techRow = style({
    display: "flex",
    justifyContent: "space-between",
    gap: 16,
    padding: "12px 0",
    selectors: {
        "& + &": { borderTop: `1px solid ${palette.line}` },
    },
});

export const techLabel = style({ fontWeight: 600 });

export const techValue = style({ margin: 0, textAlign: "right" });

export const bar = style({
    position: "relative",
    zIndex: 2,
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "14px 16px 16px",
    background: palette.accent,
    fontSize: 13,
});

export const barInfo = style({
    display: "flex",
    flexDirection: "column",
    gap: 1,
});

export const barPrice = style({
    fontFamily: serif,
    fontSize: 21,
    fontWeight: 700,
});

export const barFormat = style({ fontWeight: 700, fontSize: 14 });

export const barButton = style({ width: 190, flexShrink: 0 });
