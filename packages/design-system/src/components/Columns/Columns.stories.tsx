import { Box } from "@frak-labs/design-system/components/Box";
import { Column } from "@frak-labs/design-system/components/Column";
import { Columns } from "@frak-labs/design-system/components/Columns";
import { Text } from "@frak-labs/design-system/components/Text";
import type { ComponentProps } from "react";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

type ColumnWidth = NonNullable<ComponentProps<typeof Column>["width"]>;

const row = (widths: ColumnWidth[]) =>
    widths.map((width) => (
        <Column key={width} width={width}>
            <Swatch>{width}</Swatch>
        </Column>
    ));

const three = [1, 2, 3].map((n) => (
    <Column key={n}>
        <Swatch>{n}</Swatch>
    </Column>
));

const meta = preview.meta({
    title: "Layout/Columns",
    component: Columns,
    subcomponents: { Column },
    args: { space: "s", children: row(["1/2", "1/2"]) },
    parameters: { layout: "padded" },
    decorators: [
        (Story) => (
            <div style={{ width: "100%" }}>
                <Story />
            </div>
        ),
    ],
});

export const Halves = meta.story();

export const ThirdAndTwoThirds = meta.story({
    args: { children: row(["1/3", "2/3"]) },
});

export const QuarterAndThreeQuarters = meta.story({
    args: { children: row(["1/4", "3/4"]) },
});

export const FifthsMixed = meta.story({
    args: { children: row(["1/5", "2/5", "3/5"]) },
});

export const ContentAndHalf = meta.story({
    args: { children: row(["content", "1/2"]) },
});

export const SpaceExtraSmall = meta.story({
    args: { space: "xs", children: three },
});

export const SpaceNone = meta.story({
    args: { space: "none", children: three },
});

export const SpaceExtraLarge = meta.story({
    args: { space: "xl", children: three },
});

export const AlignTop = meta.story({
    args: {
        alignY: "top",
        children: [
            <Column key="short">
                <Swatch>short</Swatch>
            </Column>,
            <Column key="tall">
                <Swatch>
                    <Box style={{ height: 64 }}>tall</Box>
                </Swatch>
            </Column>,
        ],
    },
});

const tallColumns = [
    <Column key="short">
        <Swatch>short</Swatch>
    </Column>,
    <Column key="tall">
        <Swatch>
            <Box style={{ height: 64 }}>tall</Box>
        </Swatch>
    </Column>,
];

export const AlignCenter = meta.story({
    args: { alignY: "center", children: tallColumns },
});

export const AlignBottom = meta.story({
    args: { alignY: "bottom", children: tallColumns },
});

export const LongSentenceInTwoColumns = meta.story({
    args: {
        children: [0, 1].map((index) => (
            <Column key={index}>
                <Text>{fixtures.longSentence}</Text>
            </Column>
        )),
    },
});

export const NonLatinBesideContentWidth = meta.story({
    args: {
        children: [
            <Column key="char" width="content">
                <Text>{fixtures.singleChar}</Text>
            </Column>,
            <Column key="text">
                <Text>{fixtures.nonLatin}</Text>
            </Column>,
        ],
    },
});

export const LongUnbreakableText = meta.story({
    args: {
        children: [
            <Column key="email">
                <Text>
                    firstname.lastname.example@averylongsubdomain123.example.org
                </Text>
            </Column>,
            <Column key="char">
                <Text>A</Text>
            </Column>,
        ],
    },
});
