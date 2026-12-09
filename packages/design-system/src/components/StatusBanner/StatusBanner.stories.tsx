import { StatusBanner } from "@frak-labs/design-system/components/StatusBanner";
import { InfoIcon } from "@frak-labs/design-system/icons";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/StatusBanner",
    component: StatusBanner,
    args: { title: "You are offline" },
    parameters: { layout: "padded" },
});

export const TitleOnly = meta.story();

export const WithDescriptionAndDismiss = meta.story({
    args: {
        title: "Pairing in progress",
        description: "Keep this screen open.",
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});

export const AlertWithCustomIcon = meta.story({
    args: {
        role: "alert",
        icon: <InfoIcon width={20} height={20} />,
        title: "Session expired",
        description: "Sign in again to continue.",
    },
});

export const LongUnbreakable = meta.story({
    args: {
        title: fixtures.unbreakableEmail,
        description: fixtures.unbreakableEmail,
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});

export const LongSentence = meta.story({
    args: {
        title: fixtures.longSentence,
        description: longText(3),
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});

export const SingleCharacter = meta.story({
    args: { title: fixtures.singleChar },
});

export const NonLatinAndEmoji = meta.story({
    args: {
        title: fixtures.nonLatin,
        description: fixtures.nonLatin,
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});
