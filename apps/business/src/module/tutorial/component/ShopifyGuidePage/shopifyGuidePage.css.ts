import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";
import * as layout from "../../tutorial.css";

// Same black as the recorded admin frame, so the bezel merges with it and hides whatever corners each scene has.
export const bezel = style({
    width: "100%",
    padding: alias.spacing.xs,
    borderRadius: alias.cornerRadius.l,
    background: "#0a0a0a",
});

// Bezel radius minus its padding, so both curves stay concentric.
export const video = style([
    layout.video,
    { borderRadius: alias.cornerRadius.s },
]);
