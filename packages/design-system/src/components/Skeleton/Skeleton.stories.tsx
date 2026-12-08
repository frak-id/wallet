import { Skeleton } from "@frak-labs/design-system/components/Skeleton";
import preview from "#.storybook/preview";

const meta = preview.meta({
    title: "Feedback/Skeleton",
    component: Skeleton,
});

export const Text = meta.story({
    decorators: [
        (Story) => (
            <div style={{ width: 200 }}>
                <Story />
            </div>
        ),
    ],
});

export const Circle = meta.story({
    args: { variant: "circle", width: 40, height: 40 },
});

export const Rect = meta.story({
    args: { variant: "rect", height: 80 },
    decorators: [
        (Story) => (
            <div style={{ width: 200 }}>
                <Story />
            </div>
        ),
    ],
});

export const NoDimensions = meta.story({ args: { variant: "circle" } });

export const PercentageWidth = meta.story({
    args: { width: "100%", height: "2rem" },
    decorators: [
        (Story) => (
            <div style={{ width: 120 }}>
                <Story />
            </div>
        ),
    ],
});
