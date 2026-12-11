import { fadeIn } from "@frak-labs/design-system/keyframes";
import { vars } from "@frak-labs/design-system/theme";
import { alias, safeArea } from "@frak-labs/design-system/tokens";
import { keyframes, style } from "@vanilla-extract/css";

const popIn = keyframes({
    from: { opacity: 0, transform: "scale(0.9)" },
    to: { opacity: 1, transform: "scale(1)" },
});

/** The amount a celebration leads with: it pops in, or only fades with reduced motion. */
export const celebrationAmount = style({
    animation: `${popIn} 0.3s cubic-bezier(0.23, 1, 0.32, 1) both`,
    "@media": {
        "(prefers-reduced-motion: reduce)": {
            animation: `${fadeIn} 0.2s ease both`,
        },
    },
});

export const celebrationScreen = style({
    minHeight: "100dvh",
    display: "flex",
    flexDirection: "column",
    backgroundColor: vars.surface.background2,
    paddingLeft: alias.spacing.l,
    paddingRight: alias.spacing.l,
    paddingTop: `calc(${safeArea.top} + ${alias.spacing.l})`,
    paddingBottom: `calc(${safeArea.bottom} + ${alias.spacing.l})`,
    "@media": {
        // The overlay turns into a centred card there.
        "screen and (min-width: 1024px)": { minHeight: 480 },
    },
});

export const celebrationBody = style({
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: alias.spacing.m,
    textAlign: "center",
});

export const celebrationActions = style({
    display: "flex",
    flexDirection: "column",
    gap: alias.spacing.s,
    width: "100%",
});
