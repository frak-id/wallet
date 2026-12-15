import type { PromotionAdmin } from "@frak-labs/backend-elysia/orchestration/schemas";
import {
    createDataTableColumnHelper,
    DataTable,
} from "@frak-labs/design-system/components/DataTable";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { PlusIcon } from "@frak-labs/design-system/icons";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/module/common/component/Button";
import { promotionsQueryOptions, useSetPromotionEnabled } from "../api";
import { formatCount, formatEur } from "../format";
import { budgetCell, codeCell, wideCell } from "../internal.css";
import { BudgetBar } from "./GameSetup";
import { PromotionForm } from "./PromotionForm";
import { PromotionStatusBadge } from "./StatusBadges";
import {
    ConfirmAction,
    ErrorNotice,
    PeriodCell,
    RevealOnMount,
    Section,
    TableCard,
} from "./ui";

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
        <Section
            description={t("internal.promotions.list.description")}
            actions={
                editing === null && (
                    <Button
                        icon={<PlusIcon width={16} height={16} />}
                        onClick={() => setEditing("new")}
                    >
                        {t("internal.promotions.list.create")}
                    </Button>
                )
            }
        >
            <Stack space="m">
                {(editing === "new" || editedPromotion) && (
                    <RevealOnMount key={editing}>
                        <PromotionForm
                            promotion={editedPromotion}
                            onClose={close}
                        />
                    </RevealOnMount>
                )}
                <PromotionsTable
                    promotions={promotions}
                    editing={editing}
                    onEdit={setEditing}
                />
            </Stack>
        </Section>
    );
}

const columnHelper = createDataTableColumnHelper<PromotionAdmin>();

const LISTED_BRANDS = 2;

function ScopeCell({ promotion }: { promotion: PromotionAdmin }) {
    const { t } = useTranslation();
    if (promotion.merchants === null) {
        return (
            <Text variant="bodySmall" className={wideCell}>
                {t("internal.promotions.scope.all")}
            </Text>
        );
    }
    const names = promotion.merchants.map(({ name }) => name);
    const hidden = names.length - LISTED_BRANDS;
    return (
        <Text variant="bodySmall" className={wideCell} title={names.join(", ")}>
            {names.slice(0, LISTED_BRANDS).join(", ")}
            {hidden > 0 &&
                ` ${t("internal.promotions.table.moreBrands", { count: hidden })}`}
        </Text>
    );
}

function recipientsLabel(promotion: PromotionAdmin, t: TFunction): string {
    return promotion.recipients
        .map((recipient) => t(`internal.promotions.recipient.${recipient}`))
        .join(" · ");
}

function PromotionsTable({
    promotions,
    editing,
    onEdit,
}: {
    promotions: PromotionAdmin[];
    editing: Editing;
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
                        <Stack space="xxs">
                            <Inline space="xs" alignY="center" wrap={false}>
                                <span className={codeCell}>
                                    {row.original.code}
                                </span>
                                <PromotionStatusBadge
                                    status={row.original.status}
                                />
                            </Inline>
                            <Text variant="caption" color="secondary">
                                {row.original.name}
                            </Text>
                        </Stack>
                    ),
                }),
                columnHelper.accessor("multiplier", {
                    header: t("internal.promotions.table.multiplier"),
                    cell: ({ row }) => (
                        <Stack space="none" className={wideCell}>
                            <Text variant="bodySmall" weight="semiBold">
                                ×{row.original.multiplier}
                            </Text>
                            <Text variant="caption" color="secondary">
                                {recipientsLabel(row.original, t)}
                            </Text>
                        </Stack>
                    ),
                }),
                columnHelper.display({
                    id: "scope",
                    header: t("internal.promotions.table.scope"),
                    cell: ({ row }) => <ScopeCell promotion={row.original} />,
                }),
                columnHelper.accessor("startsAt", {
                    header: t("internal.promotions.table.period"),
                    cell: ({ row }) => (
                        <PeriodCell
                            start={row.original.startsAt}
                            end={row.original.endsAt}
                        />
                    ),
                    sortFn: "datetime",
                }),
                columnHelper.display({
                    id: "budget",
                    header: t("internal.promotions.table.budget"),
                    cell: ({ row: { original } }) => (
                        <Stack space="xxs" className={budgetCell}>
                            <BudgetBar
                                budget={{
                                    total: original.budget,
                                    used: original.budgetUsed,
                                }}
                            />
                            <Text variant="caption" color="tertiary">
                                {t("internal.promotions.table.spendValue", {
                                    owed: formatEur(
                                        original.spend.owed,
                                        locale
                                    ),
                                    paid: formatEur(
                                        original.spend.paid,
                                        locale
                                    ),
                                    count: original.spend.rewards,
                                    rewards: formatCount(
                                        original.spend.rewards,
                                        locale
                                    ),
                                })}
                            </Text>
                        </Stack>
                    ),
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
        <TableCard>
            <DataTable
                data={promotions}
                columns={columns}
                emptyMessage={t("internal.promotions.list.empty")}
                rowDataAttributes={{
                    "data-selected": (row) =>
                        row.original.id === editing ? "true" : undefined,
                }}
            />
        </TableCard>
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
            <Stack space="xs" align="right">
                <Button
                    variant="ghost"
                    size="none"
                    onClick={() => onEdit(promotion.id)}
                >
                    {t("internal.promotions.actions.edit")}
                </Button>
                {promotion.status !== "ended" &&
                    (disabled ? (
                        <Button
                            variant="ghost"
                            size="none"
                            loading={setEnabled.isPending}
                            onClick={() => setEnabled.mutate(true)}
                        >
                            {t("internal.promotions.actions.enable")}
                        </Button>
                    ) : (
                        <ConfirmAction
                            trigger={
                                <Button variant="ghost" size="none">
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
            </Stack>
            <ErrorNotice error={setEnabled.error} />
        </Stack>
    );
}
