import type { EstimatedReward, SubscriptionRewards } from "@frak-labs/core-sdk";
import { formatAmount } from "@frak-labs/core-sdk";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@frak-labs/design-system/components/Table";
import { Text } from "@frak-labs/design-system/components/Text";
import { formatAmountRange } from "@frak-labs/wallet-shared";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
    buildPlanTable,
    buildRewardTables,
    type PlanAudience,
    type PlanTableRow,
    type RewardCell,
    type RewardRange,
    type TierAxis,
} from "../../rewardTable";

/** `yours`: what the user earns, set in bold; the friend's share stays grey. */
export type RewardColumn = {
    label: string;
    reward: EstimatedReward;
    yours: boolean;
};

export type PlanColumn = {
    label: string;
    audience: PlanAudience;
    yours: boolean;
};

type GridRow = { label: string; cells: (RewardCell | undefined)[] };

/** Whose purchase the tiers count: the user's own, or the referred friend's. */
type TableBuyer = "you" | "friend";

const headKeys = {
    basket: {
        you: "explorer.rewardTable.yourBasket",
        friend: "explorer.rewardTable.friendBasket",
    },
    eligible: {
        you: "explorer.rewardTable.eligibleProducts",
        friend: "explorer.rewardTable.eligibleProducts",
    },
    quantity: {
        you: "explorer.rewardTable.yourItems",
        friend: "explorer.rewardTable.friendItems",
    },
} as const satisfies Record<TierAxis, Record<TableBuyer, string>>;

export function RewardTable({
    buyer,
    columns,
    minPurchase,
}: {
    buyer: TableBuyer;
    columns: RewardColumn[];
    minPurchase: number | undefined;
}) {
    const { t } = useTranslation();
    const rangeText = useRangeText();
    const sections = buildRewardTables(
        columns.map(({ reward }) => reward),
        minPurchase
    );
    return sections.map(({ axis, columns: shown, rows }) => (
        <RewardGrid
            key={axis}
            headLabel={t(headKeys[axis][buyer])}
            columns={shown.map((index) => columns[index])}
            rows={rows.map((row) => ({
                label: rangeText(row.range),
                cells: row.cells,
            }))}
            plainPercent={axis === "eligible"}
        />
    ));
}

/** One row per step range of a subscription plan, each cell paid on every step of it. */
export function PlanRewardTable({
    stepsLabel,
    subscription,
    columns,
}: {
    stepsLabel: string;
    subscription: SubscriptionRewards;
    columns: PlanColumn[];
}) {
    const { t } = useTranslation();
    const byReward =
        subscription.stepBy === "amount" || subscription.stepBy === "duration";
    const rows = buildPlanTable(
        subscription,
        columns.map(({ audience }) => audience)
    ).map((row) => ({
        label: stepRangeText(t, row, byReward),
        cells: row.cells,
    }));
    return <RewardGrid headLabel={stepsLabel} columns={columns} rows={rows} />;
}

function stepRangeText(
    t: TFunction,
    { from, to }: PlanTableRow,
    byReward: boolean
): string {
    if (from === to) {
        return t(
            byReward
                ? "reward.plan.step.labelReward"
                : "reward.plan.step.label",
            { step: from }
        );
    }
    return t(
        byReward
            ? "explorer.detail.plan.rewardRange"
            : "explorer.detail.plan.paymentRange",
        { from, to }
    );
}

/** `plainPercent`: the head already says the products, so a cell reads "10%". */
function RewardGrid({
    headLabel,
    columns,
    rows,
    plainPercent = false,
}: {
    headLabel: string;
    columns: { label: string; yours: boolean }[];
    rows: GridRow[];
    plainPercent?: boolean;
}) {
    const cellText = useCellText(plainPercent);
    return (
        <Table variant="plain">
            <TableHeader>
                <TableRow>
                    <TableHead>
                        <Text as="span" variant="caption" color="secondary">
                            {headLabel}
                        </Text>
                    </TableHead>
                    {columns.map(({ label }) => (
                        <TableHead key={label} align="right" hug>
                            <Text as="span" variant="caption" color="secondary">
                                {label}
                            </Text>
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.label}>
                        <TableHead scope="row">
                            <Text
                                as="span"
                                variant="bodySmall"
                                color="secondary"
                            >
                                {row.label}
                            </Text>
                        </TableHead>
                        {columns.map(({ label, yours }, index) => (
                            <TableCell key={label} align="right" hug>
                                <Text
                                    as="span"
                                    variant="bodySmall"
                                    weight={yours ? "semiBold" : undefined}
                                    color={yours ? undefined : "secondary"}
                                >
                                    {cellText(row.cells[index])}
                                </Text>
                            </TableCell>
                        ))}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

function useRangeText() {
    const { t } = useTranslation();
    return (range: RewardRange): string => {
        switch (range.kind) {
            case "every":
                return t("explorer.rewardTable.everyPurchase");
            case "below":
                return t("explorer.rewardTable.below", {
                    max: formatAmount(range.max),
                });
            case "between":
                return formatAmountRange(range.min, range.max);
            case "from":
                return t("explorer.detail.tierAndAbove", {
                    min: formatAmount(range.min),
                });
            case "items":
                return itemsText(t, range);
        }
    };
}

function itemsText(
    t: TFunction,
    { min, last }: Extract<RewardRange, { kind: "items" }>
): string {
    if (last === undefined) {
        return t("explorer.rewardTable.items.orMore", { count: min });
    }
    if (min === last) {
        return t("explorer.rewardTable.items.exactly", { count: min });
    }
    if (min === 0) {
        return t("explorer.rewardTable.items.upTo", { count: last });
    }
    return t("explorer.rewardTable.items.range", { min, max: last });
}

function useCellText(plainPercent: boolean) {
    const { t } = useTranslation();
    return (cell: RewardCell | undefined): string => {
        if (!cell) return "—";
        if (cell.kind === "amount") return formatAmount(cell.eur);
        return t(
            cell.matchedItems && !plainPercent
                ? "explorer.detail.percentOfEligible"
                : "explorer.rewardTable.percent",
            { percent: cell.percent }
        );
    };
}
