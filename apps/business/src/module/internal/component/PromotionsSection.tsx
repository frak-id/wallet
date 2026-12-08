import type { PromotionAdmin } from "@frak-labs/backend-elysia/orchestration/schemas";
import { Card } from "@frak-labs/design-system/components/Card";
import {
    createDataTableColumnHelper,
    DataTable,
} from "@frak-labs/design-system/components/DataTable";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Spread } from "@frak-labs/design-system/components/Spread";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { PlusIcon } from "@frak-labs/design-system/icons";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/module/common/component/Button";
import { promotionsQueryOptions, useSetPromotionEnabled } from "../api";
import { formatCount, formatDateTime, formatEur } from "../format";
import { codeCell } from "../internal.css";
import { BudgetBar } from "./GameSetup";
import { PromotionForm } from "./PromotionForm";
import { PromotionStatusBadge } from "./StatusBadges";
import { ConfirmAction, ErrorNotice } from "./ui";

type Editing = string | null;

export function PromotionsSection() {
    const { t } = useTranslation();
    const { data: promotions } = useSuspenseQuery(promotionsQueryOptions());
    const [editing, setEditing] = useState<Editing>(null);
    const close = () => setEditing(null);
    const editedPromotion =
        editing === null || editing === "new"
            ? undefined
            : promotions.find(({ id }) => id === editing);

    useEffect(() => {
        if (editing !== null && editing !== "new" && !editedPromotion) {
            setEditing(null);
        }
    }, [editing, editedPromotion]);

    return (
        <Stack space="m">
            <Spread space="m">
                <Text as="h2" variant="heading3">
                    {t("internal.promotions.list.title")}
                </Text>
                {editing === null && (
                    <Button
                        icon={<PlusIcon width={16} height={16} />}
                        onClick={() => setEditing("new")}
                    >
                        {t("internal.promotions.list.create")}
                    </Button>
                )}
            </Spread>
            {(editing === "new" || editedPromotion) && (
                <PromotionForm
                    key={editing}
                    promotion={editedPromotion}
                    onClose={close}
                />
            )}
            <PromotionsTable promotions={promotions} onEdit={setEditing} />
        </Stack>
    );
}

const columnHelper = createDataTableColumnHelper<PromotionAdmin>();

function scopeLabel(promotion: PromotionAdmin, t: TFunction): string {
    return promotion.merchants === null
        ? t("internal.promotions.scope.all")
        : promotion.merchants.map(({ name }) => name).join(", ");
}

function recipientsLabel(promotion: PromotionAdmin, t: TFunction): string {
    return promotion.recipients
        .map((recipient) => t(`internal.promotions.recipient.${recipient}`))
        .join(" · ");
}

function PromotionsTable({
    promotions,
    onEdit,
}: {
    promotions: PromotionAdmin[];
    onEdit: (promotionId: string) => void;
}) {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;

    const columns = useMemo(
        () =>
            columnHelper.columns([
                columnHelper.accessor("code", {
                    header: t("internal.promotions.table.promotion"),
                    cell: ({ row }) => (
                        <Stack space="none">
                            <span className={codeCell}>
                                {row.original.code}
                            </span>
                            <Text variant="caption" color="secondary">
                                {row.original.name}
                            </Text>
                        </Stack>
                    ),
                }),
                columnHelper.accessor("multiplier", {
                    header: t("internal.promotions.table.multiplier"),
                    cell: ({ getValue }) => `×${getValue()}`,
                }),
                columnHelper.display({
                    id: "scope",
                    header: t("internal.promotions.table.scope"),
                    cell: ({ row }) => (
                        <Stack space="none">
                            <Text variant="bodySmall">
                                {scopeLabel(row.original, t)}
                            </Text>
                            <Text variant="caption" color="secondary">
                                {recipientsLabel(row.original, t)}
                            </Text>
                        </Stack>
                    ),
                }),
                columnHelper.accessor("startsAt", {
                    header: t("internal.promotions.table.period"),
                    cell: ({ row }) => (
                        <Stack space="none">
                            <Text variant="bodySmall">
                                {formatDateTime(row.original.startsAt, locale)}
                            </Text>
                            <Text variant="caption" color="secondary">
                                → {formatDateTime(row.original.endsAt, locale)}
                            </Text>
                        </Stack>
                    ),
                    sortFn: "datetime",
                }),
                columnHelper.accessor("status", {
                    header: t("internal.promotions.table.status"),
                    cell: ({ getValue }) => (
                        <PromotionStatusBadge status={getValue()} />
                    ),
                    enableSorting: false,
                }),
                columnHelper.display({
                    id: "budget",
                    header: t("internal.promotions.table.budget"),
                    cell: ({ row }) => (
                        <BudgetBar
                            budget={{
                                total: row.original.budget,
                                used: row.original.budgetUsed,
                            }}
                        />
                    ),
                }),
                columnHelper.display({
                    id: "spend",
                    header: t("internal.promotions.table.spend"),
                    cell: ({ row }) =>
                        t("internal.promotions.table.spendValue", {
                            owed: formatEur(row.original.spend.owed, locale),
                            paid: formatEur(row.original.spend.paid, locale),
                        }),
                }),
                columnHelper.display({
                    id: "rewards",
                    header: t("internal.promotions.table.rewards"),
                    cell: ({ row }) =>
                        formatCount(row.original.spend.rewards, locale),
                    meta: { align: "right" },
                }),
                columnHelper.display({
                    id: "actions",
                    cell: ({ row }) => (
                        <PromotionActions
                            promotion={row.original}
                            onEdit={onEdit}
                        />
                    ),
                    meta: { align: "right" },
                }),
            ]),
        [t, locale, onEdit]
    );

    return (
        <Card radius="m" padding="none">
            <DataTable
                data={promotions}
                columns={columns}
                emptyMessage={t("internal.promotions.list.empty")}
            />
        </Card>
    );
}

function PromotionActions({
    promotion,
    onEdit,
}: {
    promotion: PromotionAdmin;
    onEdit: (promotionId: string) => void;
}) {
    const { t } = useTranslation();
    const setEnabled = useSetPromotionEnabled(promotion.id);
    const disabled = promotion.status === "disabled";

    return (
        <Stack space="xs" align="right">
            <Inline space="xs" align="right">
                <Button
                    variant="ghost"
                    size="small"
                    onClick={() => onEdit(promotion.id)}
                >
                    {t("internal.promotions.actions.edit")}
                </Button>
                {promotion.status !== "ended" &&
                    (disabled ? (
                        <Button
                            variant="secondary"
                            size="small"
                            loading={setEnabled.isPending}
                            onClick={() => setEnabled.mutate(true)}
                        >
                            {t("internal.promotions.actions.enable")}
                        </Button>
                    ) : (
                        <ConfirmAction
                            trigger={
                                <Button variant="secondary" size="small">
                                    {t("internal.promotions.actions.disable")}
                                </Button>
                            }
                            title={t("internal.promotions.disable.title", {
                                code: promotion.code,
                            })}
                            description={t(
                                "internal.promotions.disable.description"
                            )}
                            confirmLabel={t(
                                "internal.promotions.disable.confirm"
                            )}
                            destructive
                            mutation={setEnabled}
                            variables={false}
                        />
                    ))}
            </Inline>
            <ErrorNotice error={setEnabled.error} />
        </Stack>
    );
}
