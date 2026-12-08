import { Card } from "@frak-labs/design-system/components/Card";
import {
    FunnelChart,
    type FunnelStep,
} from "@frak-labs/design-system/components/FunnelChart";
import preview from "#.storybook/preview";

const steps: FunnelStep[] = [
    { label: "Share CTA seen", value: 48_200 },
    { label: "Share initiated", value: 14_460, delta: 12 },
    { label: "Link shared", value: 7_230, delta: -4 },
    { label: "Referred", value: 4_800, delta: 8 },
    { label: "Converted", value: 2_384, delta: 21 },
];

const meta = preview.meta({
    title: "Charts/FunnelChart",
    component: FunnelChart,
    args: { steps },
    parameters: { layout: "padded" },
    decorators: [
        (Story) => (
            <div style={{ width: "min(480px, 100%)" }}>
                <Card radius="m">
                    <Story />
                </Card>
            </div>
        ),
    ],
});

export const FiveSteps = meta.story();

export const TwoSteps = meta.story({ args: { steps: steps.slice(0, 2) } });

export const CustomFormatter = meta.story({
    args: { valueFormatter: (value) => `${(value / 1000).toFixed(1)}k` },
});
