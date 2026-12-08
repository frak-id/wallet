import { Checkbox } from "@frak-labs/design-system/components/Checkbox";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/Checkbox",
    component: Checkbox,
    args: { "aria-label": "Accept" },
});

export const Unchecked = meta.story();

export const Checked = meta.story({ args: { defaultChecked: true } });

export const Indeterminate = meta.story({
    args: { checked: "indeterminate" },
});

export const DisabledUnchecked = meta.story({ args: { disabled: true } });

export const DisabledChecked = meta.story({
    args: { disabled: true, defaultChecked: true },
});

export const Large = meta.story({
    args: { size: "l", defaultChecked: true },
});
