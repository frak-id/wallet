import { style } from "@vanilla-extract/css";
import { recipe } from "@vanilla-extract/recipes";
import { vars } from "../../theme.css";
import { alias } from "../../tokens.css";

// Lets the root shrink inside a flex row, so the list's maxWidth tracks the space actually there.
export const tabsRoot = style({
    minWidth: 0,
});

export const tabsList = recipe({
    base: {
        display: "inline-flex",
        alignItems: "center",
        alignSelf: "flex-start",
        width: "fit-content",
        maxWidth: "100%",
    },
    variants: {
        variant: {
            // Grey-track segmented control (default), content-sized.
            segmented: {
                padding: "2px",
                borderRadius: "10px",
                backgroundColor: vars.surface.muted,
                // Scrolls when too wide; the 2px padding keeps the trigger focus ring inside the clip.
                overflowX: "auto",
            },
            // Trackless navigation bar — active tab is a floating white pill
            // (Figma "Tabs - Navigation bar").
            navigation: {
                gap: "0",
                // Wraps when too wide: a scroll clip would cut the trigger focus ring, which has no padding to sit in.
                flexWrap: "wrap",
            },
        },
        // Opt-in: stretch the list to fill its container so triggers can split
        // the row equally (paired with `fullWidth` on each TabsTrigger).
        fullWidth: {
            true: { width: "100%" },
            false: {},
        },
    },
    defaultVariants: {
        variant: "segmented",
        fullWidth: false,
    },
});

export const tabsTrigger = recipe({
    base: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        background: "transparent",
        fontFamily: "inherit",
        fontSize: "14px",
        lineHeight: "22px",
        fontWeight: 500,
        color: vars.text.disabled,
        cursor: "pointer",
        transition: "background-color 0.15s ease, color 0.15s ease",
        whiteSpace: "nowrap",
        ":focus": {
            outline: "none",
        },
        selectors: {
            // Keyboard-only grey ring; `TabsTrigger` flags focus a pointer caused.
            "&:focus-visible:not([data-pointer-focus])": {
                boxShadow: `0 0 0 2px ${vars.border.focus}`,
            },
            '&:not([data-state="active"]):hover': {
                color: vars.text.secondary,
            },
            "&:disabled": {
                cursor: "not-allowed",
                opacity: 0.5,
            },
        },
    },
    variants: {
        variant: {
            segmented: {
                height: "28px",
                paddingLeft: alias.spacing.xl,
                paddingRight: alias.spacing.xl,
                borderRadius: alias.cornerRadius.s,
                selectors: {
                    '&[data-state="active"]': {
                        backgroundColor: vars.surface.elevated,
                        color: vars.text.primary,
                    },
                },
            },
            navigation: {
                height: "36px",
                paddingLeft: alias.spacing.m,
                paddingRight: alias.spacing.m,
                paddingTop: alias.spacing.xs,
                paddingBottom: alias.spacing.xs,
                borderRadius: alias.cornerRadius.m,
                selectors: {
                    '&[data-state="active"]': {
                        backgroundColor: vars.surface.elevated,
                        color: vars.text.primary,
                    },
                },
            },
        },
        // Opt-in: each trigger grows to split the row equally (paired with
        // `fullWidth` on TabsList), but never below its label, or the label spills out both sides.
        fullWidth: {
            true: {
                flex: 1,
                minWidth: "max-content",
            },
            false: {},
        },
    },
    compoundVariants: [
        {
            variants: { variant: "segmented", fullWidth: true },
            style: {
                paddingLeft: alias.spacing.s,
                paddingRight: alias.spacing.s,
            },
        },
    ],
    defaultVariants: {
        variant: "segmented",
        fullWidth: false,
    },
});

// Radix makes the panel a tab stop, so keyboard users can reach panels with nothing focusable inside.
export const tabsContent = style({
    outline: "none",
    selectors: {
        "&:focus-visible": {
            boxShadow: `0 0 0 2px ${vars.border.focus}`,
        },
    },
});
