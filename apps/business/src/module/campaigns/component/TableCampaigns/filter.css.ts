import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const filters = style({
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: alias.spacing.s,
    rowGap: alias.spacing.s,
    alignItems: "center",
});

// Lets the search row shrink with the screen, so the field's `maxWidth` has a width to resolve against.
export const filtersMain = style({
    minWidth: 0,
});

export const filtersSearch = style({
    width: "343px",
    maxWidth: "100%",
});
