import { EmptyState } from "@frak-labs/design-system/components/EmptyState";
import { WalletIcon } from "@frak-labs/design-system/icons";
import { fixtures, longText } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/EmptyState",
    component: EmptyState,
    args: { title: "No rewards yet" },
    parameters: { layout: "padded" },
});

export const TitleOnly = meta.story();

export const WithIconDescriptionAndAction = meta.story({
    args: {
        icon: <WalletIcon width={32} height={32} />,
        description: "Share a product to start earning.",
        action: { label: "Explore brands", onClick: () => {} },
    },
});

export const LongUnbreakable = meta.story({
    args: {
        title: fixtures.unbreakableEmail,
        description: fixtures.unbreakableEmail,
        action: { label: fixtures.unbreakableEmail, onClick: () => {} },
    },
});

export const LongSentence = meta.story({
    args: {
        title: fixtures.longSentence,
        description: longText(3),
        action: { label: fixtures.longSentence, onClick: () => {} },
    },
});

export const NonLatinAndEmoji = meta.story({
    args: { title: fixtures.nonLatin, description: fixtures.nonLatin },
});
