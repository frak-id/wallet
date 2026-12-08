import { Inline } from "@frak-labs/design-system/components/Inline";
import { Text } from "@frak-labs/design-system/components/Text";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const pair = [<Swatch key="a">a</Swatch>, <Swatch key="b">b</Swatch>];

const meta = preview.meta({
    title: "Layout/Inline",
    component: Inline,
    args: { space: "xs", children: pair },
});

const wide = [
    (Story: () => React.ReactElement) => (
        <div style={{ width: 240 }}>
            <Story />
        </div>
    ),
];

export const Default = meta.story();

export const AlignLeft = meta.story({
    args: { align: "left" },
    decorators: wide,
});

export const AlignCenter = meta.story({
    args: { align: "center" },
    decorators: wide,
});

export const AlignRight = meta.story({
    args: { align: "right" },
    decorators: wide,
});

export const AlignSpaceBetween = meta.story({
    args: { align: "space-between" },
    decorators: wide,
});

export const Wraps = meta.story({
    args: {
        children: ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"].map(
            (chip) => <Swatch key={chip}>{chip}</Swatch>
        ),
    },
    decorators: [
        (Story) => (
            <div style={{ width: 160 }}>
                <Story />
            </div>
        ),
    ],
});

export const Fill = meta.story({ args: { fill: true }, decorators: wide });

export const BaselineAligned = meta.story({
    args: {
        space: "s",
        alignY: "baseline",
        children: [
            <Text key="a" as="span" variant="display">
                Big
            </Text>,
            <Text key="b" variant="tiny">
                tiny
            </Text>,
        ],
    },
});

export const Empty = meta.story({ args: { children: undefined } });

export const LongUnbreakableText = meta.story({
    args: {
        children: [
            <Swatch key="a">
                firstname.lastname.example@averylongsubdomain123.example.org
            </Swatch>,
            <Swatch key="b">A</Swatch>,
        ],
    },
});
