import { vars } from "@frak-labs/design-system/theme";
import { brand } from "@frak-labs/design-system/tokens";
import { globalStyle } from "@vanilla-extract/css";

globalStyle('html[data-page="authentication"]', {
    background: vars.surface.background2,
    color: brand.colors.neutral.grey800,
    // The page scrolls only when the form is taller than the window; hide the bar, keep wheel/touch.
    scrollbarWidth: "none",
});

// WebKit/Blink scrollbar hiding (scrollbar-width is Firefox-only).
globalStyle(
    'html[data-page="authentication"]::-webkit-scrollbar, html[data-page="authentication"] body::-webkit-scrollbar',
    {
        display: "none",
    }
);

globalStyle('html[data-page="authentication"] a', {
    color: brand.colors.neutral.grey800,
});
