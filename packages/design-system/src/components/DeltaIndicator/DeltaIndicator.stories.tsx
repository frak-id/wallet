import { DeltaIndicator } from "@frak-labs/design-system/components/DeltaIndicator";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/DeltaIndicator",
    component: DeltaIndicator,
    args: { delta: 12 },
});

export const Positive = meta.story({ args: { delta: 12, size: "m" } });

export const Negative = meta.story({ args: { delta: -5, size: "m" } });

export const Zero = meta.story({ args: { delta: 0, size: "m" } });

export const SmallPositive = meta.story({ args: { delta: 12, size: "s" } });

export const SmallNegative = meta.story({ args: { delta: -5, size: "s" } });

export const SmallZero = meta.story({ args: { delta: 0, size: "s" } });

export const HugeNumber = meta.story({
    args: { delta: Number(fixtures.hugeNumber) },
});

export const HugeNegativeNumber = meta.story({
    args: { delta: -Number(fixtures.hugeNumber) },
});

export const Fractional = meta.story({ args: { delta: 0.1 + 0.2 } });

export const NegativeZero = meta.story({ args: { delta: -0 } });
