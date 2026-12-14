import { base } from "@frak-labs/design-system/utils";
// Pull the InAppBanner vanilla-extract styles into this module's dependency graph
// so the vanillaExtractInlinePlugin aggregates them into the `cssSource` string
// injected by <frak-banner> via useLightDomStyles. Without this side-effect import,
// InAppBanner renders with the `inAppBanner_*` class names but zero matching CSS rules.
import "@frak-labs/design-system/styles/inAppBanner";
import { fadeInDown } from "@frak-labs/design-system/keyframes";
import { vars } from "@frak-labs/design-system/theme";
import { alias, brand, fontSize } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import { buttonReset } from "@/styles/sharedBaseCss.css";

const mutedGrey = "#979797";

const rootBase = style({
    position: "relative",
    display: "flex",
    animation: `${fadeInDown} 300ms ease-out`,
});

export const iconSvg = style({
    width: "100%",
    height: "100%",
});

export const referral = style([
    base,
    rootBase,
    {
        flexDirection: "row",
        alignItems: "center",
        gap: alias.spacing.m,
        padding: alias.spacing.m,
        backgroundColor: "#ffffff",
        color: vars.text.primary,
        border: `${alias.borderWidth.xs} solid ${vars.border.default}`,
        borderRadius: alias.cornerRadius.m,
    },
]);

export const referralIconWrapper = style({
    flexShrink: 0,
    alignSelf: "flex-start",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: "40px",
    height: "40px",
    overflow: "hidden",
});

export const referralImage = style({
    maxWidth: "100%",
    maxHeight: "100%",
    width: "auto",
    height: "auto",
    objectFit: "contain",
    display: "block",
});

export const referralBody = style({
    flex: 1,
    minWidth: 0,
});

export const referralTitle = style([
    base,
    {
        fontSize: fontSize.m,
        fontWeight: brand.typography.fontWeight.semiBold,
        color: vars.text.primary,
        lineHeight: "22px",
    },
]);

export const referralDescription = style([
    base,
    {
        marginBottom: alias.spacing.xs,
        fontSize: fontSize.s,
        color: mutedGrey,
        lineHeight: "22px",
    },
]);

export const referralCta = style([
    buttonReset,
    {
        display: "inline-block",
        padding: `${alias.spacing.xs} ${alias.spacing.m}`,
        border: "1px solid #000000",
        borderRadius: alias.cornerRadius.full,
        color: vars.text.primary,
        fontSize: fontSize.xxs,
        fontWeight: brand.typography.fontWeight.bold,
        lineHeight: "12px",
        textTransform: "uppercase",
    },
]);

export const pendingCta = style([referralCta, { textDecoration: "none" }]);

export const pendingBody = style({ paddingRight: "24px" });

export const pendingClose = style([
    buttonReset,
    {
        position: "absolute",
        top: alias.spacing.xs,
        right: alias.spacing.xs,
        width: "24px",
        height: "24px",
        fontSize: "18px",
        lineHeight: "24px",
        color: mutedGrey,
    },
]);

export const promotionLine = style([
    base,
    {
        marginBottom: alias.spacing.xs,
        fontSize: fontSize.xs,
        lineHeight: "16px",
        color: mutedGrey,
    },
]);

export const frakLogo = style({
    position: "absolute",
    right: alias.spacing.m,
    bottom: alias.spacing.s,
    pointerEvents: "none",
});

// Injected at build time by vanillaExtractInlinePlugin with the
// compiled CSS string. Placeholder satisfies TypeScript.
export const cssSource: string = "";
