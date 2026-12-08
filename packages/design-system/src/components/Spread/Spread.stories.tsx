import { Box } from "@frak-labs/design-system/components/Box";
import { Spread } from "@frak-labs/design-system/components/Spread";
import { Text } from "@frak-labs/design-system/components/Text";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const meta = preview.meta({
    title: "Layout/Spread",
    component: Spread,
    args: {
        children: [
            <Swatch key="start">start</Swatch>,
            <Swatch key="end">end</Swatch>,
        ],
    },
    decorators: [
        (Story) => (
            <Box style={{ width: 280 }}>
                <Story />
            </Box>
        ),
    ],
});

export const Horizontal = meta.story();

export const Vertical = meta.story({
    args: {
        direction: "vertical",
        align: "top",
        children: [
            <Swatch key="top">top</Swatch>,
            <Swatch key="bottom">bottom</Swatch>,
        ],
    },
    decorators: [
        (Story) => (
            <Box style={{ height: 120 }}>
                <Story />
            </Box>
        ),
    ],
});

const tall = (label: string) => [
    <Swatch key="tall">
        tall
        <br />
        item
    </Swatch>,
    <Swatch key="label">{label}</Swatch>,
];

export const AlignTop = meta.story({
    args: { align: "top", space: "s", children: tall("top") },
});

export const AlignCenter = meta.story({
    args: { align: "center", space: "s", children: tall("center") },
});

export const AlignBottom = meta.story({
    args: { align: "bottom", space: "s", children: tall("bottom") },
});

export const LongUnbreakableText = meta.story({
    args: {
        space: "s",
        children: [
            <Text key="text">
                firstname.lastname.example@averylongsubdomain123.example.org
            </Text>,
            <Swatch key="end">end</Swatch>,
        ],
    },
});

export const LongSentence = meta.story({
    args: {
        space: "s",
        children: [
            <Text key="text">{fixtures.longSentence}</Text>,
            <Swatch key="end">end</Swatch>,
        ],
    },
});

export const SingleChild = meta.story({
    args: { children: <Swatch>only</Swatch> },
});
