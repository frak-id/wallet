import { Tiles } from "@frak-labs/design-system/components/Tiles";
import preview from "#.storybook/preview";
import { Swatch } from "#.storybook/Swatch";

const tiles = ["none", "xxs", "xs", "s"].map((label) => (
    <Swatch key={label}>{label}</Swatch>
));

const meta = preview.meta({
    title: "Layout/Tiles",
    component: Tiles,
    args: { columns: 2, space: "xs", children: tiles },
    decorators: [
        (Story) => (
            <div style={{ width: 240 }}>
                <Story />
            </div>
        ),
    ],
});

export const TwoColumns = meta.story();

export const OneColumn = meta.story({ args: { columns: 1 } });

export const ThreeColumns = meta.story({ args: { columns: 3 } });

export const FourColumns = meta.story({ args: { columns: 4 } });

export const ResponsiveColumns = meta.story({
    args: { columns: { mobile: 1, tablet: 2, desktop: 4 }, space: "s" },
    decorators: [],
});

export const Empty = meta.story({
    args: { columns: 3, space: undefined, children: undefined },
});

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
