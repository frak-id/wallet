import { Card } from "@frak-labs/design-system/components/Card";
import {
    Bar,
    BarChart,
    BarXAxis,
    ChartTooltip,
    NumericYAxis,
    ReferenceLine,
} from "@frak-labs/design-system/components/charts";
import { LegendItem } from "@frak-labs/design-system/components/LegendItem";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { vars } from "@frak-labs/design-system/theme";
import { chartBox, chartBoxTall } from "#.storybook/chart.css";
import { chartFixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

type BarPoint = { label: string; value: number };

const { purchases, daily } = chartFixtures;

function Purchases({
    data,
    average,
}: {
    data: readonly BarPoint[];
    average: number;
}) {
    return (
        <Card radius="m">
            <Stack space="m">
                <BarChart
                    className={chartBox}
                    data={[...data]}
                    locale="en-US"
                    margin={{ top: 8, right: 44, bottom: 40, left: 8 }}
                >
                    <Bar dataKey="value" fill={vars.icon.action} />
                    <ReferenceLine label={`${average}\navg/mo`} y={average} />
                    <BarXAxis />
                    <NumericYAxis
                        formatter={(v) => (v === 0 ? "0" : `${v / 1000}k`)}
                        ticks={[0, 5000]}
                    />
                    <ChartTooltip
                        rows={(point) => [
                            {
                                color: vars.icon.action,
                                label: "Purchases",
                                value: (point.value as number) ?? 0,
                            },
                        ]}
                        showDatePill={false}
                    />
                </BarChart>
                <LegendItem layout="stacked" swatchColor={vars.icon.action}>
                    Purchases
                </LegendItem>
            </Stack>
        </Card>
    );
}

function DailySeries({
    data,
    color,
}: {
    data: readonly BarPoint[];
    color: string;
}) {
    return (
        <Card radius="m">
            <BarChart
                className={chartBoxTall}
                data={[...data]}
                locale="en-US"
                margin={{ top: 8, right: 16, bottom: 40, left: 8 }}
            >
                <Bar dataKey="value" fill={color} />
                <BarXAxis />
                <NumericYAxis />
                <ChartTooltip
                    rows={(point) => [
                        {
                            color,
                            label: "Clicks",
                            value: (point.value as number) ?? 0,
                        },
                    ]}
                    showDatePill={false}
                />
            </BarChart>
        </Card>
    );
}

const meta = preview.meta({
    title: "Charts/BarChart",
    component: BarChart,
    subcomponents: { Bar, BarXAxis, NumericYAxis, ReferenceLine, ChartTooltip },
    parameters: { layout: "padded" },
    decorators: [
        (Story) => (
            <div style={{ width: "min(480px, 100%)" }}>
                <Story />
            </div>
        ),
    ],
});

export const WithReferenceLine = meta.story({
    render: () => <Purchases data={purchases} average={3500} />,
});

export const DailyClicks = meta.story({
    render: () => <DailySeries data={daily} color={vars.icon.action} />,
});

export const DailyActions = meta.story({
    render: () => <DailySeries data={daily} color={vars.icon.success} />,
});

export const SingleDataPoint = meta.story({
    render: () => (
        <DailySeries
            data={[{ label: "Sep 01", value: 42 }]}
            color={vars.icon.action}
        />
    ),
});

export const AllZeros = meta.story({
    render: () => (
        <DailySeries
            data={[
                { label: "Sep 01", value: 0 },
                { label: "Sep 02", value: 0 },
                { label: "Sep 03", value: 0 },
            ]}
            color={vars.icon.action}
        />
    ),
});

export const VeryLargeValue = meta.story({
    render: () => (
        <DailySeries
            data={[
                { label: "Sep 01", value: 9_000_000_000_000 },
                { label: "Sep 02", value: 12 },
                { label: "Sep 03", value: 4_500_000_000_000 },
            ]}
            color={vars.icon.action}
        />
    ),
});
