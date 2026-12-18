import { vars } from "@frak-labs/design-system/theme";
import {
    alias,
    fontSize,
    glass,
    safeArea,
    shadow,
} from "@frak-labs/design-system/tokens";
import { style, styleVariants } from "@vanilla-extract/css";
import { NATIVE_BOTTOM_ACTION_HEIGHT_VAR } from "@/module/native-glass/constants";

const heroOverlap = 25;
const heroBadgeBottom = `calc(${alias.spacing.m} + ${heroOverlap}px)`;
// Matches the GlassButton / GlassCloseButton diameter; the toolbar band height
// and the centered title's side clearance are both derived from it so they
// can't drift if the button size changes.
const toolbarButtonSize = 44;

export const heroImageSheet = style({
    marginBottom: `-${heroOverlap}px`,
});

/**
 * iOS "scroll edge effect" behind the fixed toolbar — a progressive backdrop
 * blur that feathers from a heavy top edge downward (same look as the Explorer
 * list). Bleeds up behind the status bar and out to both edges; sits under the
 * buttons / title (zIndex 0) and never intercepts taps. Height = safe-area
 * band + button row + feather.
 */
// Feather the blur out toward the bottom edge: full effect down to 45%, then
// fade to none. Concentrates the frost at the top (behind the status bar),
// mirroring the progressive ScrollEdgeBlur without needing stacked layers.
const toolbarBlurMask =
    "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 100%)";

export const toolbarBlur = style({
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: `calc(max(${alias.spacing.m}, ${safeArea.top}) + ${toolbarButtonSize}px + 12px)`,
    zIndex: 0,
    pointerEvents: "none",
    maskImage: toolbarBlurMask,
    WebkitMaskImage: toolbarBlurMask,
    // Animate the blur *radius* (not opacity): WebKit snaps opacity transitions
    // on backdrop-filter elements, but transitions the radius smoothly. Hidden
    // at blur(0) over the resting hero photo; fades in once content scrolls
    // under the toolbar. Unprefixed only — Lightning CSS adds the -webkit- pair
    // (declaring both would collapse it to -webkit- only, killing web blur).
    backdropFilter: "blur(0px)",
    transition: "backdrop-filter 0.28s ease-out",
    "@media": {
        "(prefers-reduced-motion: reduce)": {
            transition: "none",
        },
    },
});

export const toolbarBlurVisible = style({
    backdropFilter: "blur(16px)",
});

/**
 * Centered toolbar title — the merchant name mirrored into the fixed actions
 * band, hidden until the large in-body name scrolls under it. Absolutely
 * centered (rather than a third flex slot) so it stays optically centered
 * regardless of whether the trailing share button is present, and padded on
 * both sides to clear the 44px glass buttons so a long name ellipsizes between
 * them instead of sliding under one.
 */
export const toolbarTitle = style({
    position: "absolute",
    left: 0,
    right: 0,
    // Mirrors DetailSheetActions' own padding-top
    // (max(spacing.m, safe-area-inset-top) in detailSheet.css.ts) so the title
    // sits on the button row; kept in sync manually — update both together.
    top: `max(${alias.spacing.m}, ${safeArea.top})`,
    height: toolbarButtonSize,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: `calc(${toolbarButtonSize}px + ${alias.spacing.l})`,
    paddingRight: `calc(${toolbarButtonSize}px + ${alias.spacing.l})`,
    margin: 0,
    opacity: 0,
    // Slide up a few px while fading in — a subtle iOS-style toolbar title
    // reveal, kept in sync with the scroll-edge blur.
    transform: "translateY(6px)",
    transition: "opacity 0.28s ease-out, transform 0.28s ease-out",
    pointerEvents: "none",
    "@media": {
        "(prefers-reduced-motion: reduce)": {
            transform: "none",
            transition: "none",
        },
    },
});

export const toolbarTitleVisible = style({
    opacity: 1,
    transform: "translateY(0)",
});

/**
 * Inner text: ellipsizes a longer merchant name. Its own element because
 * `text-overflow` doesn't apply to an anonymous flex item; `min-width: 0`
 * lets it shrink below content width inside the centered flex row.
 */
export const toolbarTitleText = style({
    minWidth: 0,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
});

/**
 * Horizontal scroll container for the hero image carousel.
 * Follows the same scroll-snap pattern as Onboarding.
 */
export const heroSlider = style({
    display: "flex",
    overflowX: "auto",
    scrollSnapType: "x mandatory",
    overscrollBehaviorX: "contain",
    scrollbarWidth: "none",
    touchAction: "pan-x",
    WebkitOverflowScrolling: "touch",
    width: "100%",
    height: "100%",
    selectors: {
        "&::-webkit-scrollbar": {
            display: "none",
        },
    },
});

/**
 * Individual slide — fills the carousel viewport. The hero image inside
 * uses `object-fit: cover` so it fills the whole 232 px area, cropping
 * top/bottom as needed without any blurred background fill.
 */
export const heroSlide = style({
    position: "relative",
    flex: "0 0 100%",
    scrollSnapAlign: "start",
    scrollSnapStop: "always",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    backgroundColor: vars.surface.disabled,
});

/**
 * Hero image — fills the slide using `object-fit: cover` so the image
 * keeps its aspect ratio while covering the whole hero area (cropping
 * top/bottom when needed). No blurred background is rendered behind it.
 */
export const heroImage = style({
    position: "relative",
    zIndex: 1,
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: "center",
});

/**
 * End date and image count share one row so a long date wraps before the count.
 */
export const heroBadges = style({
    position: "absolute",
    bottom: heroBadgeBottom,
    left: alias.spacing.m,
    right: alias.spacing.m,
    display: "flex",
    alignItems: "flex-end",
    gap: alias.spacing.xs,
    // Spans the photo's width: let swipes through to the slider.
    pointerEvents: "none",
    // `heroImage` is z-index 1 too; without it the photo paints over the row.
    zIndex: 1,
});

export const endDate = style({
    display: "inline-flex",
    alignItems: "flex-start",
    gap: alias.spacing.xs,
    color: vars.text.onAction,
    opacity: 0.8,
});

// Centres the 16px clock on the first 22px bodySmall line when the date wraps.
export const endDateIcon = style({
    flexShrink: 0,
    marginTop: (22 - 16) / 2,
});

export const imageCountBadge = style({
    flexShrink: 0,
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    gap: alias.spacing.xxs,
    padding: "6px 10px",
    borderRadius: alias.cornerRadius.full,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    backdropFilter: "blur(16px)",
    color: vars.text.onAction,
});

/**
 * Body content area.
 * Extra bottom padding reserves room for the floating footer so the last
 * section isn't hidden behind the blurred "Partager et gagner" bar.
 */
const footerClearance = "96px";
const largeButtonMinHeight = "48px";

export const bodyContent = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.m,
    margin: 0,
});

/** Room for the web footer's stack of buttons, keyed by how many it shows. */
export const bodyContentWebFooter = styleVariants(
    { 1: 1, 2: 2, 3: 3 },
    (buttons) => [
        bodyContent,
        {
            paddingBottom: `calc(${footerClearance} + ${buttons - 1} * (${largeButtonMinHeight} + ${alias.spacing.m}) + ${safeArea.bottom})`,
        },
    ]
);

/** Clears the native prominent glass CTA (iOS 26), whose height UIKit reports. */
export const bodyContentNativeFooter = style([
    bodyContent,
    {
        paddingBottom: `calc(var(${NATIVE_BOTTOM_ACTION_HEIGHT_VAR}, 72px) + ${alias.spacing.m})`,
    },
]);

/** The affiliate-link error, floated just above the native CTA. */
export const nativeFooterError = style({
    position: "fixed",
    left: alias.spacing.m,
    right: alias.spacing.m,
    bottom: `calc(var(${NATIVE_BOTTOM_ACTION_HEIGHT_VAR}, 72px) + ${alias.spacing.s})`,
    padding: `${alias.spacing.xs} ${alias.spacing.m}`,
    borderRadius: alias.cornerRadius.m,
    backgroundColor: vars.surface.elevated,
    boxShadow: shadow.elevated,
    zIndex: 3,
});

/**
 * Floating footer variant — overrides the sticky DetailSheetFooter so the
 * primary CTA hovers above content with a frosted-glass backdrop, mirroring
 * the wallet BottomTabBar aesthetic.
 */
export const floatingFooter = style({
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: glass.fill,
    backdropFilter: "blur(18px) saturate(140%)",
    borderTop: "1px solid rgba(0, 0, 0, 0.04)",
    zIndex: 3,
    "@media": {
        "screen and (min-width: 1024px)": {
            position: "sticky",
        },
    },
});

/**
 * Brand text group (name + reward summary).
 */
export const brandInfo = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.xs,
    flex: 1,
    minWidth: 0,
});

const brandLogoSize = 48;

// Body padding on both sides, then the gap and the logo beside the title.
const brandTitleColumn = `(100vw - 3 * ${alias.spacing.m} - ${brandLogoSize}px)`;

// heading1's 28px from a ~376px screen up; scaled down to a 22px floor
// below so typical merchant names hold on one line at 320px.
export const brandLink = style({
    fontSize: `clamp(22px, calc(${brandTitleColumn} / 10), ${fontSize["3xl"]})`,
    // heading1's 38px at 28px; scaling with the font keeps the line box at 38px.
    lineHeight: 38 / 28,
    color: "inherit",
    textDecoration: "none",
    selectors: {
        "&:hover, &:active": {
            color: "inherit",
            opacity: 0.7,
        },
        "&:visited": {
            color: "inherit",
        },
    },
});

// Not `nowrap`: that would stop an over-long last word from breaking.
export const brandLinkTail = style({
    display: "inline-block",
    maxWidth: "100%",
});

export const brandLinkIcon = style({
    display: "inline-block",
    verticalAlign: ".05em",
    marginLeft: 4,
});

/**
 * Brand logo — circular image.
 */
export const brandLogo = style({
    width: brandLogoSize,
    height: brandLogoSize,
    borderRadius: "50%",
    objectFit: "cover",
    flexShrink: 0,
});

/**
 * Body content area.
 */
export const description = style({
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: alias.spacing.xs,
});

/**
 * Description text with "read more" truncation.
 */
export const descriptionText = style({
    display: "-webkit-box",
    WebkitLineClamp: 5,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
});

/**
 * "Starting on" badge shown above the reward card for upcoming campaigns.
 */
export const startingBadge = style({
    alignSelf: "flex-start",
});
