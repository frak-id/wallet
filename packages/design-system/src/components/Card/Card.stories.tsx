import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@frak-labs/design-system/components/Card";
import { Text } from "@frak-labs/design-system/components/Text";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Layout/Card",
    component: Card,
    subcomponents: { CardHeader, CardTitle, CardDescription },
    args: { children: <Text as="span">Card content</Text> },
});

export const Elevated = meta.story({ args: { variant: "elevated" } });

export const Muted = meta.story({ args: { variant: "muted" } });

export const Secondary = meta.story({ args: { variant: "secondary" } });

export const RadiusSmall = meta.story({ args: { radius: "s" } });

export const RadiusMedium = meta.story({ args: { radius: "m" } });

export const RadiusLarge = meta.story({ args: { radius: "l" } });

export const PaddingNone = meta.story({
    args: { padding: "none", variant: "muted" },
});

export const PaddingCompact = meta.story({
    args: { padding: "compact", variant: "muted" },
});

export const PaddingDefault = meta.story({
    args: { padding: "default", variant: "muted" },
});

export const WithHeader = meta.story({
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Title</CardTitle>
                <CardDescription>Description</CardDescription>
            </CardHeader>
            <Text>Body</Text>
        </Card>
    ),
});

export const LongUnbreakableText = meta.story({
    args: {
        children: (
            <Text>
                firstname.lastname.example@averylongsubdomain123.example.org
            </Text>
        ),
    },
});

export const NonLatinAndEmoji = meta.story({
    args: { children: <Text>{fixtures.nonLatin}</Text> },
});

export const Empty = meta.story({ args: { children: undefined } });
