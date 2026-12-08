import { Column } from "@frak-labs/design-system/components/Column";
import { Columns } from "@frak-labs/design-system/components/Columns";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const meta = preview.meta({
    title: "Layout/Column",
    component: Column,
    parameters: { layout: "padded" },
    decorators: [
        (Story) => (
            <Columns space="s">
                <Story />
                <Column>
                    <Swatch>sibling</Swatch>
                </Column>
            </Columns>
        ),
    ],
});

export const Default = meta.story({
    args: { children: <Swatch>auto</Swatch> },
});

export const Half = meta.story({
    args: { width: "1/2", children: <Swatch>1/2</Swatch> },
});

export const Third = meta.story({
    args: { width: "1/3", children: <Swatch>1/3</Swatch> },
});

export const Content = meta.story({
    args: { width: "content", children: <Swatch>content</Swatch> },
});
