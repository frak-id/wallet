import { Box } from "@frak-labs/design-system/components/Box";
import { ContentBlock } from "@frak-labs/design-system/components/ContentBlock";
import { Text } from "@frak-labs/design-system/components/Text";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const meta = preview.meta({
    title: "Layout/ContentBlock",
    component: ContentBlock,
    args: { maxWidth: "160px", children: <Swatch>max 160px</Swatch> },
    decorators: [
        (Story) => (
            <Box style={{ width: 280 }} backgroundColor="secondary">
                <Story />
            </Box>
        ),
    ],
});

export const AlignCenter = meta.story({ args: { align: "center" } });

export const AlignLeft = meta.story({ args: { align: "left" } });

export const LongUnbreakableText = meta.story({
    args: {
        maxWidth: "200px",
        children: (
            <Text>
                firstname.lastname.example@averylongsubdomain123.example.org
            </Text>
        ),
    },
});

export const MaxWidthWiderThanParent = meta.story({
    args: {
        maxWidth: "600px",
        children: (
            <Text>
                Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do
                eiusmod tempor incididunt ut labore et dolore magna aliqua.
            </Text>
        ),
    },
    decorators: [
        (Story) => (
            <Box style={{ width: 200 }}>
                <Story />
            </Box>
        ),
    ],
});
