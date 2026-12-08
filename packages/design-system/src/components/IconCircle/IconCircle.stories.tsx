import { IconCircle } from "@frak-labs/design-system/components/IconCircle";
import { CheckIcon, WalletIcon } from "@frak-labs/design-system/icons";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Layout/IconCircle",
    component: IconCircle,
    args: { children: <WalletIcon width={20} height={20} /> },
});

export const NeutralSmall = meta.story({
    args: { tone: "neutral", size: "sm" },
});

export const NeutralMedium = meta.story({
    args: { tone: "neutral", size: "md" },
});

export const NeutralLarge = meta.story({
    args: { tone: "neutral", size: "lg" },
});

export const ActionSmall = meta.story({ args: { tone: "action", size: "sm" } });

export const ActionMedium = meta.story({
    args: { tone: "action", size: "md" },
});

export const ActionLarge = meta.story({ args: { tone: "action", size: "lg" } });

export const OversizedIcon = meta.story({
    args: { size: "sm", children: <CheckIcon width={64} height={64} /> },
});
