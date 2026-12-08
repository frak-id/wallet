import { Card } from "@frak-labs/design-system/components/Card";
import {
    PieChart,
    PieSlice,
    PieSliceLabels,
} from "@frak-labs/design-system/components/charts";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { LegendItem } from "@frak-labs/design-system/components/LegendItem";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { vars } from "@frak-labs/design-system/theme";
import { useState } from "react";
import preview from "#.storybook/preview";

const colors = [vars.icon.action, vars.icon.success, vars.icon.warning];

type Bucket = { label: string; value: number };

function SharingPie({ buckets }: { buckets: Bucket[] }) {
    const segments = buckets.map((bucket, i) => ({
        ...bucket,
        color: colors[i % colors.length],
    }));
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    return (
        <Card radius="m">
            <Stack space="m">
                <Inline align="center" space="none">
                    <PieChart
                        data={segments}
                        hoveredIndex={hoveredIndex}
                        onHoverChange={setHoveredIndex}
                    >
                        {segments.map((s, i) => (
                            <PieSlice index={i} key={s.label} />
                        ))}
                        <PieSliceLabels />
                    </PieChart>
                </Inline>
                <Inline space="xl" wrap>
                    {segments.map((s) => (
                        <LegendItem
                            layout="stacked"
                            swatchColor={s.color}
                            key={s.label}
                        >
                            {s.label}
                        </LegendItem>
                    ))}
                </Inline>
            </Stack>
        </Card>
    );
}

const meta = preview.meta({
    title: "Charts/PieChart",
    component: PieChart,
    subcomponents: { PieSlice, PieSliceLabels },
    parameters: { layout: "padded" },
});

export const SharingByPlatform = meta.story({
    render: () => (
        <SharingPie
            buckets={[
                { label: "Merchant site", value: 62 },
                { label: "Wallet app", value: 38 },
            ]}
        />
    ),
});

export const SharingByDevice = meta.story({
    render: () => (
        <SharingPie
            buckets={[
                { label: "Mobile", value: 54 },
                { label: "Desktop", value: 31 },
                { label: "Tablet", value: 15 },
            ]}
        />
    ),
});

export const SingleSlice = meta.story({
    render: () => (
        <SharingPie buckets={[{ label: "Wallet app", value: 100 }]} />
    ),
});

export const VeryLargeValue = meta.story({
    render: () => (
        <SharingPie
            buckets={[
                { label: "Merchant site", value: 9_000_000_000_000 },
                { label: "Wallet app", value: 1 },
            ]}
        />
    ),
});
