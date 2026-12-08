import { InAppBanner } from "@frak-labs/design-system/components/InAppBanner";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/InAppBanner",
    component: InAppBanner,
    args: {
        title: "Open in your browser",
        description: "Some features need a full browser to work.",
        cta: "Open browser",
        dismissLabel: "Dismiss",
        onAction: () => {},
        onDismiss: () => {},
    },
    parameters: { layout: "padded" },
});

export const Default = meta.story();

export const LongUnbreakable = meta.story({
    args: {
        title: fixtures.unbreakableEmail,
        description: fixtures.unbreakableEmail,
        cta: fixtures.unbreakableEmail,
    },
});

export const LongSentence = meta.story({
    args: {
        title: fixtures.longSentence,
        description: longText(3),
        cta: fixtures.longSentence,
    },
});

export const SingleCharacter = meta.story({
    args: {
        title: fixtures.singleChar,
        description: fixtures.singleChar,
        cta: fixtures.singleChar,
    },
});

export const NonLatinAndEmoji = meta.story({
    args: {
        title: fixtures.nonLatin,
        description: fixtures.nonLatin,
        cta: fixtures.nonLatin,
    },
});
