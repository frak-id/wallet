import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { palette } from "../components/page.css";

export const expressLabel = style({
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    textAlign: "center",
});

export const divider = style({
    display: "flex",
    alignItems: "center",
    gap: 12,
    fontSize: 12,
    opacity: 0.72,
    selectors: {
        "&::before, &::after": {
            content: '""',
            flex: 1,
            height: 1,
            background: palette.line,
        },
    },
});

export const fields = style({
    display: "flex",
    flexDirection: "column",
    gap: 10,
});

export const fieldRow = style({
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 10,
});

export const field = style({
    display: "flex",
    flexDirection: "column",
    gap: 1,
    minWidth: 0,
    padding: "8px 12px",
    border: `1px solid ${palette.line}`,
    borderRadius: 2,
    background: palette.background,
});

export const fieldLabel = style({ fontSize: 11, opacity: 0.72 });

export const fieldValue = style({
    fontSize: 14.5,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
});

export const option = recipe({
    base: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 14px",
        border: `1px solid ${palette.line}`,
        borderRadius: 2,
    },
    variants: { selected: { true: { borderColor: palette.brand } } },
});

export const radio = recipe({
    base: {
        flexShrink: 0,
        width: 18,
        height: 18,
        borderRadius: "50%",
        border: `1.5px solid ${palette.line}`,
    },
    variants: {
        selected: {
            true: {
                borderColor: palette.brand,
                background: `radial-gradient(${palette.brand} 0 5px, transparent 6px)`,
            },
        },
    },
});

export const optionText = style({
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: 1,
});

export const optionStrong = style({ fontWeight: 600 });

export const note = style({ margin: 0, fontSize: 12.5, opacity: 0.72 });

export const cardLogos = style({ display: "flex", gap: 4 });

export const cardLogo = style({
    padding: "2px 6px",
    border: `1px solid ${palette.line}`,
    borderRadius: 3,
    fontSize: 9.5,
    fontWeight: 700,
});
