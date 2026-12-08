import { AlertMessage } from "@frak-labs/design-system/components/AlertMessage";
import {
    ExclamationTriangleIcon,
    InfoIcon,
} from "@frak-labs/design-system/icons";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/AlertMessage",
    component: AlertMessage,
    args: {
        icon: <InfoIcon width={24} height={24} />,
        title: "Transfer pending",
        description: "It usually takes a few minutes.",
    },
    parameters: { layout: "padded" },
});

export const Neutral = meta.story({ args: { tone: "neutral" } });

export const Warning = meta.story({ args: { tone: "warning" } });

export const Danger = meta.story({ args: { tone: "danger" } });

export const WithStepsActionAndDismiss = meta.story({
    args: {
        tone: "warning",
        icon: <ExclamationTriangleIcon width={24} height={24} />,
        title: "Passkey not found",
        description: "Try one of these:",
        steps: [
            "Unlock your phone",
            "Turn on iCloud Keychain",
            "Retry from this device",
        ],
        action: { label: "Try again", onClick: () => {} },
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});

export const LongUnbreakable = meta.story({
    args: {
        tone: "danger",
        title: fixtures.unbreakableEmail,
        description: fixtures.unbreakableEmail,
        steps: [fixtures.unbreakableEmail],
        action: { label: fixtures.unbreakableEmail, onClick: () => {} },
        onDismiss: () => {},
        dismissLabel: "Dismiss",
    },
});

export const LongSentence = meta.story({
    args: {
        tone: "neutral",
        title: fixtures.longSentence,
        description: longText(3),
    },
});

export const NonLatinAndEmoji = meta.story({
    args: {
        tone: "warning",
        title: fixtures.nonLatin,
        description: undefined,
    },
});
