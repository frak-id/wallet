import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const items = [
    <Swatch key="1">1</Swatch>,
    <Swatch key="2">2</Swatch>,
    <Swatch key="3">3</Swatch>,
];

const meta = preview.meta({
    title: "Layout/Stack",
    component: Stack,
    args: { space: "s", children: items },
});

export const Default = meta.story();

export const TightSpace = meta.story({ args: { space: "xxs" } });

export const LooseSpace = meta.story({ args: { space: "xl" } });

const aligned = [
    <Swatch key="1">short</Swatch>,
    <Swatch key="2">a longer item</Swatch>,
];

const narrow = [
    (Story: () => React.ReactElement) => (
        <div style={{ width: 160 }}>
            <Story />
        </div>
    ),
];

export const AlignLeft = meta.story({
    args: { space: "xs", align: "left", children: aligned },
    decorators: narrow,
});

export const AlignCenter = meta.story({
    args: { space: "xs", align: "center", children: aligned },
    decorators: narrow,
});

export const AlignRight = meta.story({
    args: { space: "xs", align: "right", children: aligned },
    decorators: narrow,
});

export const Empty = meta.story({ args: { space: "m", children: undefined } });

export const LongUnbreakableText = meta.story({
    args: {
        space: "xs",
        children: [
            <Text key="1">
                firstname.lastname.example@averylongsubdomain123.example.org
            </Text>,
            <Text key="2">A</Text>,
        ],
    },
});
