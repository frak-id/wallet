import { ProgressBar } from "@frak-labs/design-system/components/ProgressBar";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/ProgressBar",
    component: ProgressBar,
    args: { value: 60, label: "Progress" },
    decorators: [
        (Story) => (
            <div style={{ width: 240 }}>
                <Story />
            </div>
        ),
    ],
});

export const Primary = meta.story({ args: { tone: "primary" } });

export const Success = meta.story({ args: { tone: "success" } });

export const Empty = meta.story({ args: { value: 0, label: "0%" } });

export const Quarter = meta.story({ args: { value: 25, label: "25%" } });

export const Full = meta.story({ args: { value: 100, label: "100%" } });

export const Thick = meta.story({
    args: { value: 40, height: 12, label: "Thick" },
});

export const NegativeClampsToZero = meta.story({
    args: { value: -40, label: "Negative" },
});

export const HugeValueClampsToHundred = meta.story({
    args: { value: Number(fixtures.hugeNumber), label: "Huge" },
});

export const FractionalRounds = meta.story({
    args: { value: 33.333, label: "Fractional" },
});
