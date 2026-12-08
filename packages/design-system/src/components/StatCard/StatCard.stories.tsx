import { StatCard } from "@frak-labs/design-system/components/StatCard";
import { WalletIcon } from "@frak-labs/design-system/icons";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Data/StatCard",
    component: StatCard,
    args: { amount: "€1,284.00", label: "Total earned" },
});

export const Default = meta.story();

export const Highlighted = meta.story({ args: { highlighted: true } });

export const WithIcon = meta.story({
    args: {
        amount: "€84.20",
        label: "Available",
        icon: <WalletIcon width={16} height={16} />,
    },
});

export const HugeNumber = meta.story({
    args: {
        amount: fixtures.hugeNumber,
        label: fixtures.hugeNumber,
        highlighted: true,
    },
});

export const LongUnbreakable = meta.story({
    args: {
        amount: fixtures.unbreakableEmail,
        label: fixtures.unbreakableEmail,
    },
});

export const LongSentence = meta.story({
    args: {
        amount: fixtures.longSentence,
        label: fixtures.longSentence,
        icon: <WalletIcon width={16} height={16} />,
    },
});

export const SingleCharacter = meta.story({
    args: { amount: fixtures.singleChar, label: fixtures.singleChar },
});

export const NonLatinAndEmoji = meta.story({
    args: { amount: fixtures.nonLatin, label: fixtures.nonLatin },
});
