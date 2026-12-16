import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const regular = style({
    marginLeft: alias.spacing.xs,
    color: vars.text.secondary,
    fontWeight: 400,
});

// Below this the date often can't share the line, so it always gets its own, without the dash.
const narrow = "screen and (max-width: 389px)";

export const separator = style({
    "@media": { [narrow]: { display: "none" } },
});

// Moves to the next line as a whole; maxWidth lets it still wrap if longer than the line.
export const suffix = style({
    display: "inline-block",
    maxWidth: "100%",
    "@media": { [narrow]: { display: "block" } },
});
