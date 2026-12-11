import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { buttonReset } from "@/styles/sharedBaseCss.css";

/** Buttons in the text column and the logo under the gift, set while the widest button fits there on one line. */
export const sideBySide = style({});

const logoHeight = "24px";

export const card = style({
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    gridTemplateAreas: '"text gift" "notice notice" "actions actions"',
    alignItems: "center",
    columnGap: alias.spacing.xl,
    padding: alias.spacing.m,
    borderRadius: alias.cornerRadius.m,
    backgroundColor: vars.surface.background,
    border: `1px solid ${vars.border.default}`,
    selectors: {
        [`&${sideBySide}`]: {
            gridTemplateAreas: '"text gift" "actions gift"',
            gridTemplateRows: "auto 1fr",
            alignItems: "start",
        },
    },
});

export const cardLeft = style({
    gridArea: "text",
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xs,
});

export const cardRight = style({
    gridArea: "gift",
    selectors: {
        [`${sideBySide} &`]: {
            paddingBottom: `calc(${alias.spacing.xs} + ${logoHeight})`,
        },
    },
});

export const badge = style({
    alignSelf: "flex-start",
    backgroundColor: "#FFF534",
    borderRadius: "4px",
    padding: "4px 8px",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "12px",
    color: vars.text.primary,
});

export const message = style({
    margin: 0,
    fontSize: "16px",
    lineHeight: "22px",
    color: vars.text.primary,
    fontWeight: 600,
});

export const promotionLine = style({
    gridArea: "notice",
    margin: `${alias.spacing.xs} 0 0`,
    fontSize: "12px",
    lineHeight: "16px",
    color: vars.text.secondary,
});

export const cta = style([
    buttonReset,
    {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: alias.spacing.xxs,
        padding: `${alias.spacing.s} ${alias.spacing.m}`,

        borderRadius: alias.cornerRadius.full,
        backgroundColor: vars.text.primary,
        color: vars.text.onAction,
        fontSize: "12px",
        fontWeight: "bold",
        textTransform: "uppercase",

        selectors: {
            "&:disabled": {
                opacity: 0.7,
                cursor: "default",
            },
            [`${sideBySide} &`]: {
                whiteSpace: "nowrap",
            },
        },
    },
]);

const claimLinkState = {
    color: vars.text.onAction,
    textDecoration: "none",
};

export const claimLink = style({
    textDecoration: "none",
    selectors: {
        "&:hover": claimLinkState,
        "&:visited": claimLinkState,
        "&:focus-visible": claimLinkState,
    },
});

export const ctaSecondary = style({
    backgroundColor: "transparent",
    color: vars.text.primary,
    border: `1px solid ${vars.border.default}`,
});

export const actions = style({
    gridArea: "actions",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: alias.spacing.xs,
    marginTop: alias.spacing.s,
    selectors: {
        [`${sideBySide} &`]: {
            marginTop: alias.spacing.xs,
        },
    },
});

export const icon = style({
    margin: "-2px 0",
});

export const giftIcon = style({
    display: "block",
    flexShrink: 0,
});

export const imageWrapper = style({
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "80px",
    height: "80px",
    overflow: "hidden",
});

export const customImage = style({
    maxWidth: "100%",
    maxHeight: "100%",
    width: "auto",
    height: "auto",
    objectFit: "contain",
    display: "block",
});

export const frakLogo = style({
    display: "block",
    flexShrink: 0,
    alignSelf: "flex-end",
    marginLeft: "auto",
    selectors: {
        [`${sideBySide} &`]: {
            position: "absolute",
            right: alias.spacing.m,
            bottom: alias.spacing.m,
            height: logoHeight,
        },
    },
});

// Injected at build time by vanillaExtractInlinePlugin with the
// compiled CSS string. Placeholder satisfies TypeScript.
export const cssSource: string = "";
