import { Switch } from "@frak-labs/design-system/components/Switch";
import { Text } from "@frak-labs/design-system/components/Text";
import { expect, within } from "storybook/test";
import { fixtures } from "#.storybook/fixtures";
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

export const BesideLongLabel = meta.story({
    args: { defaultChecked: true },
    render: (args) => (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                width: "100%",
                maxWidth: 288,
            }}
        >
            <Text variant="bodySmall">{fixtures.longSentence}</Text>
            <Switch {...args} />
        </div>
    ),
    play: async ({ canvasElement }) => {
        const track = within(canvasElement).getByRole("switch");
        const thumbRight =
            track.firstElementChild?.getBoundingClientRect().right;
        expect(thumbRight).toBeLessThanOrEqual(
            track.getBoundingClientRect().right
        );
    },
});
