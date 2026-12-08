import { Text } from "@frak-labs/design-system/components/Text";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Typography/Text",
    component: Text,
    args: { children: "Frak" },
});

export const Body = meta.story({ args: { variant: "body" } });

export const Display1 = meta.story({ args: { as: "p", variant: "display1" } });

export const Display = meta.story({ args: { as: "p", variant: "display" } });

export const Heading1 = meta.story({ args: { as: "p", variant: "heading1" } });

export const Heading2 = meta.story({ args: { as: "p", variant: "heading2" } });

export const Heading3 = meta.story({ args: { as: "p", variant: "heading3" } });

export const Heading4 = meta.story({ args: { as: "p", variant: "heading4" } });

export const Heading5 = meta.story({ args: { as: "p", variant: "heading5" } });

export const Heading6 = meta.story({ args: { as: "p", variant: "heading6" } });

export const BodySmall = meta.story({ args: { variant: "bodySmall" } });

export const Caption = meta.story({ args: { variant: "caption" } });

export const Label = meta.story({ args: { variant: "label" } });

export const Overline = meta.story({ args: { variant: "overline" } });

export const Tiny = meta.story({ args: { variant: "tiny" } });

export const ColorPrimary = meta.story({ args: { color: "primary" } });

export const ColorSecondary = meta.story({ args: { color: "secondary" } });

export const ColorTertiary = meta.story({ args: { color: "tertiary" } });

export const ColorDisabled = meta.story({ args: { color: "disabled" } });

export const ColorAction = meta.story({ args: { color: "action" } });

export const ColorError = meta.story({ args: { color: "error" } });

export const ColorSuccess = meta.story({ args: { color: "success" } });

export const ColorWarning = meta.story({ args: { color: "warning" } });

export const AlignCenter = meta.story({
    args: { align: "center", children: "Centered" },
    decorators: [
        (Story) => (
            <div style={{ width: 200 }}>
                <Story />
            </div>
        ),
    ],
});

export const LongUnbreakable = meta.story({
    args: { children: fixtures.unbreakableEmail },
});

export const LongSentence = meta.story({
    args: { children: fixtures.longSentence },
});

export const SingleCharacter = meta.story({
    args: { as: "p", variant: "display1", children: fixtures.singleChar },
});

export const Empty = meta.story({ args: { children: fixtures.empty } });

export const HugeNumber = meta.story({
    args: { as: "p", variant: "heading1", children: fixtures.hugeNumber },
});

export const NonLatinAndEmoji = meta.story({
    args: { children: fixtures.nonLatin },
});
