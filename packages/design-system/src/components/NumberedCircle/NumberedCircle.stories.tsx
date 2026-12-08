import { NumberedCircle } from "@frak-labs/design-system/components/NumberedCircle";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/NumberedCircle",
    component: NumberedCircle,
    args: { number: 3 },
});

export const PrimarySmall = meta.story({
    args: { color: "primary", size: "sm" },
});

export const PrimaryMedium = meta.story({
    args: { color: "primary", size: "md" },
});

export const PrimaryLarge = meta.story({
    args: { color: "primary", size: "lg" },
});

export const SecondarySmall = meta.story({
    args: { color: "secondary", size: "sm" },
});

export const SecondaryMedium = meta.story({
    args: { color: "secondary", size: "md" },
});

export const SecondaryLarge = meta.story({
    args: { color: "secondary", size: "lg" },
});

export const ActionSmall = meta.story({
    args: { color: "action", size: "sm" },
});

export const ActionMedium = meta.story({
    args: { color: "action", size: "md" },
});

export const ActionLarge = meta.story({
    args: { color: "action", size: "lg" },
});

export const FilledSmall = meta.story({
    args: { color: "filled", size: "sm" },
});

export const FilledMedium = meta.story({
    args: { color: "filled", size: "md" },
});

export const FilledLarge = meta.story({
    args: { color: "filled", size: "lg" },
});

export const TwoDigitsInSmallest = meta.story({
    args: { number: 88, size: "sm" },
});

export const Zero = meta.story({ args: { number: 0 } });

export const HugeNumber = meta.story({
    args: { number: Number(fixtures.hugeNumber) },
});

export const Negative = meta.story({ args: { number: -12, size: "sm" } });
