import type { EstimatedReward } from "@frak-labs/core-sdk";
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
import { useTranslation } from "react-i18next";
import {
    buildRewardTable,
    type RewardCell,
    type RewardRange,
} from "../../rewardTable";

/** `yours`: what the user earns, set in bold; the friend's share stays grey. */
export type RewardColumn = {
    label: string;
    reward: EstimatedReward;
    yours: boolean;
};

export function RewardTable({
    rangeLabel,
    columns,
    minPurchase,
}: {
    rangeLabel: string;
    columns: RewardColumn[];
    minPurchase: number | undefined;
}) {
    const rangeText = useRangeText();
    const cellText = useCellText();
    const rows = buildRewardTable(
        columns.map(({ reward }) => reward),
        minPurchase
    );
    return (
        <Table variant="plain">
            <TableHeader>
                <TableRow>
                    <TableHead>
                        <Text as="span" variant="caption" color="secondary">
                            {rangeLabel}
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
                {rows.map((row) => {
                    const range = rangeText(row.range);
                    return (
                        <TableRow key={range}>
                            <TableHead scope="row">
                                <Text
                                    as="span"
                                    variant="bodySmall"
                                    color="secondary"
                                >
                                    {range}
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
                    );
                })}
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
        }
    };
}

function useCellText() {
    const { t } = useTranslation();
    return (cell: RewardCell | undefined): string => {
        if (!cell) return "—";
        if (cell.kind === "amount") return formatAmount(cell.eur);
        return t(
            cell.matchedItems
                ? "explorer.detail.percentOfEligible"
                : "explorer.rewardTable.percent",
            { percent: cell.percent }
        );
    };
}
