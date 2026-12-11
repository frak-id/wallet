import { vars } from "@frak-labs/design-system/theme";
import { alias } from "@frak-labs/design-system/tokens";
import { style } from "@vanilla-extract/css";

export const regular = style({
    marginLeft: alias.spacing.xs,
    color: vars.text.secondary,
    fontWeight: 400,
});
