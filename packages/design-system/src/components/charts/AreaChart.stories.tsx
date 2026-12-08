import { Card } from "@frak-labs/design-system/components/Card";
import {
    Area,
    AreaChart,
    ChartTooltip,
    Grid,
    NumericYAxis,
    XAxis,
} from "@frak-labs/design-system/components/charts";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { LegendItem } from "@frak-labs/design-system/components/LegendItem";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { vars } from "@frak-labs/design-system/theme";
import { chartBox } from "#.storybook/chart.css";
import { chartFixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

type AreaPoint = { date: Date; actual?: number; forecast?: number };

const revenue: readonly AreaPoint[] = chartFixtures.revenue;

function ProjectedRevenue({ data }: { data: readonly AreaPoint[] }) {
    return (
        <Card radius="m">
            <Stack space="m">
                <AreaChart
                    className={chartBox}
                    data={[...data]}
                    locale="en-US"
                    margin={{ top: 8, right: 44, bottom: 24, left: 8 }}
                >
                    <Grid />
                    <Area
                        dataKey="actual"
                        fill={vars.icon.success}
                        stroke={vars.icon.success}
                    />
                    <Area
                        dataKey="forecast"
                        fill={vars.border.default}
                        stroke={vars.border.default}
                    />
                    <XAxis />
                    <NumericYAxis
                        formatter={(v) => `${v / 1000}k€`}
                        ticks={[0, 5000, 10000, 15000]}
                    />
                    <ChartTooltip
                        rows={(point) =>
                            [
                                point.actual != null
                                    ? {
                                          color: vars.icon.success,
                                          label: "Actual revenue",
                                          value: point.actual as number,
                                      }
                                    : null,
                                point.forecast != null
                                    ? {
                                          color: vars.icon.tertiary,
                                          label: "Forecast revenue",
                                          value: point.forecast as number,
                                      }
                                    : null,
                            ].filter((row) => row !== null)
                        }
                    />
                </AreaChart>
                <Inline space="xl">
                    <LegendItem
                        layout="stacked"
                        swatchColor={vars.icon.success}
                    >
                        Actual revenue
                    </LegendItem>
                    <LegendItem
                        layout="stacked"
                        swatchColor={vars.icon.tertiary}
                    >
                        Forecast revenue
                    </LegendItem>
                </Inline>
            </Stack>
        </Card>
    );
}

const meta = preview.meta({
    title: "Charts/AreaChart",
    component: AreaChart,
    subcomponents: { Area, Grid, XAxis, NumericYAxis, ChartTooltip },
    parameters: { layout: "padded" },
    decorators: [
        (Story) => (
            <div style={{ width: "min(480px, 100%)" }}>
                <Story />
            </div>
        ),
    ],
});

export const ActualAndForecast = meta.story({
    render: () => <ProjectedRevenue data={revenue} />,
});

export const SingleDataPoint = meta.story({
    render: () => <ProjectedRevenue data={revenue.slice(0, 1)} />,
});

export const AllZeros = meta.story({
    render: () => (
        <ProjectedRevenue
            data={revenue.map((p) => ({ date: p.date, actual: 0 }))}
        />
    ),
});

export const VeryLargeValue = meta.story({
    render: () => (
        <ProjectedRevenue
            data={[
                {
                    date: new Date("2026-01-01T00:00:00Z"),
                    actual: 9_000_000_000_000,
                },
                {
                    date: new Date("2026-02-01T00:00:00Z"),
                    actual: 4_500_000_000_000,
                },
            ]}
        />
    ),
});
