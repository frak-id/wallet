import type { CashbackBrand } from "@frak-labs/backend-elysia/orchestration/schemas";
import {
    createDataTableColumnHelper,
    DataTable,
} from "@frak-labs/design-system/components/DataTable";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { Tiles } from "@frak-labs/design-system/components/Tiles";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { KpiCard } from "@/module/campaigns/component/KpiCard";
import { cashbackRecapQueryOptions } from "../api";
import { formatCount, formatEur, formatShortDateTime } from "../format";
import { nowrap, wideCell } from "../internal.css";
import { Section, TableCard } from "./ui";

const columnHelper = createDataTableColumnHelper<CashbackBrand>();

const totalEur = (brand: CashbackBrand) =>
    brand.welcomeBonusEur + brand.refereeEur;

const sum = (brands: CashbackBrand[], pick: (b: CashbackBrand) => number) =>
    brands.reduce((acc, brand) => acc + pick(brand), 0);

export function CashbackRecap() {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const { data: brands } = useSuspenseQuery(cashbackRecapQueryOptions());

    const columns = useMemo(() => {
        const kind = (count: number, amount: number) =>
            t("internal.cashback.table.kindValue", {
                rewards: formatCount(count, locale),
                amount: formatEur(amount, locale),
            });
        return columnHelper.columns([
            columnHelper.accessor("name", {
                header: t("internal.cashback.table.brand"),
                cell: ({ row }) => (
                    <Stack space="none" className={wideCell}>
                        <Text variant="bodySmall" weight="medium">
                            {row.original.name ?? row.original.merchantId}
                        </Text>
                        <Text variant="caption" color="secondary">
                            {row.original.domain}
                        </Text>
                    </Stack>
                ),
            }),
            columnHelper.accessor("users", {
                header: t("internal.cashback.table.users"),
                cell: ({ getValue }) => formatCount(getValue(), locale),
                meta: { align: "right" },
            }),
            columnHelper.display({
                id: "welcomeBonus",
                header: t("internal.cashback.table.welcomeBonus"),
                cell: ({ row }) =>
                    kind(
                        row.original.welcomeBonusCount,
                        row.original.welcomeBonusEur
                    ),
                meta: { align: "right" },
            }),
            columnHelper.display({
                id: "referee",
                header: t("internal.cashback.table.referee"),
                cell: ({ row }) =>
                    kind(row.original.refereeCount, row.original.refereeEur),
                meta: { align: "right" },
            }),
            columnHelper.accessor("pendingEur", {
                header: t("internal.cashback.table.pending"),
                cell: ({ getValue }) => formatEur(getValue(), locale),
                meta: { align: "right" },
            }),
            columnHelper.display({
                id: "total",
                header: t("internal.cashback.table.total"),
                cell: ({ row }) => formatEur(totalEur(row.original), locale),
                meta: { align: "right" },
            }),
            columnHelper.accessor("lastRewardAt", {
                header: t("internal.cashback.table.lastReward"),
                cell: ({ getValue }) => (
                    <span className={nowrap}>
                        {formatShortDateTime(getValue(), locale)}
                    </span>
                ),
                sortFn: "datetime",
            }),
        ]);
    }, [t, locale]);

    const kpis = [
        {
            label: t("internal.cashback.stats.distributed"),
            amount: formatEur(sum(brands, totalEur), locale),
        },
        {
            label: t("internal.cashback.stats.pending"),
            amount: formatEur(
                sum(brands, (b) => b.pendingEur),
                locale
            ),
            hint: t("internal.cashback.stats.pendingHint"),
        },
        {
            label: t("internal.cashback.stats.welcomeBonuses"),
            amount: formatCount(
                sum(brands, (b) => b.welcomeBonusCount),
                locale
            ),
        },
    ];

    return (
        <Stack space="xl">
            <Section
                title={t("internal.cashback.title")}
                description={t("internal.cashback.description")}
            >
                <Tiles columns={{ mobile: 1, tablet: 3 }} space="m">
                    {kpis.map((kpi) => (
                        <KpiCard key={kpi.label} {...kpi} />
                    ))}
                </Tiles>
            </Section>
            <Section title={t("internal.cashback.table.title")}>
                <TableCard>
                    <DataTable
                        data={brands}
                        columns={columns}
                        emptyMessage={t("internal.cashback.table.empty")}
                    />
                </TableCard>
            </Section>
        </Stack>
    );
}
