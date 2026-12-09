import { Box } from "@frak-labs/design-system/components/Box";
import { Text } from "@frak-labs/design-system/components/Text";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Layout/Box",
    component: Box,
    args: {
        backgroundColor: "secondary",
        borderRadius: "m",
        padding: "m",
        children: (
            <Text as="span" variant="caption">
                Box
            </Text>
        ),
    },
});

export const Default = meta.story();

export const BackgroundPrimary = meta.story({
    args: { backgroundColor: "primary" },
});

export const BackgroundTertiary = meta.story({
    args: { backgroundColor: "tertiary" },
});

export const BackgroundDisabled = meta.story({
    args: { backgroundColor: "disabled" },
});

export const BackgroundMuted = meta.story({
    args: { backgroundColor: "muted" },
});

export const BackgroundElevated = meta.story({
    args: { backgroundColor: "elevated" },
});

export const BackgroundError = meta.story({
    args: { backgroundColor: "error" },
});

export const BackgroundSuccess = meta.story({
    args: { backgroundColor: "success" },
});

export const BackgroundWarning = meta.story({
    args: { backgroundColor: "warning" },
});

export const RadiusNone = meta.story({ args: { borderRadius: "none" } });

export const RadiusExtraSmall = meta.story({ args: { borderRadius: "xs" } });

export const RadiusExtraLarge = meta.story({ args: { borderRadius: "xl" } });

export const RadiusFull = meta.story({ args: { borderRadius: "full" } });

export const ResponsivePadding = meta.story({
    args: {
        backgroundColor: "muted",
        padding: { mobile: "xs", tablet: "m", desktop: "xl" },
        children: <Text as="span">mobile / tablet / desktop</Text>,
    },
});

export const AsSection = meta.story({
    args: { as: "section", padding: "s", backgroundColor: "muted" },
});

export const LongUnbreakableText = meta.story({
    args: {
        backgroundColor: "muted",
        padding: "s",
        children: (
            <Text as="span">
                firstname.lastname.example@averylongsubdomain123.example.org
            </Text>
        ),
    },
});

export const Empty = meta.story({
    args: { backgroundColor: "muted", padding: "none", children: undefined },
});
