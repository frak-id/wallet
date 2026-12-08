import { toastSurfaceTop } from "@frak-labs/design-system/components/ToastSurface/styles";
import { style } from "@vanilla-extract/css";

export const toastOffset = style({
    vars: { [toastSurfaceTop]: "32px" },
});
