import { Switch } from "@frak-labs/design-system/components/Switch";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Controls/Switch",
    component: Switch,
    args: { "aria-label": "Notifications" },
});

export const Off = meta.story();

export const On = meta.story({ args: { defaultChecked: true } });

export const DisabledOff = meta.story({ args: { disabled: true } });

export const DisabledOn = meta.story({
    args: { disabled: true, defaultChecked: true },
});
