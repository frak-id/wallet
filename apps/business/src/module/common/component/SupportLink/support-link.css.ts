import { style } from "@vanilla-extract/css";

/** Inherits the colour of the surrounding text, error or warning; underline carries it. */
export const supportLink = style({
    color: "inherit",
    textDecoration: "underline",
});
