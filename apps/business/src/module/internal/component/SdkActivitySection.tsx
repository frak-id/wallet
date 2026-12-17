import type { SdkActivityView } from "@frak-labs/backend-elysia/orchestration/schemas";
import { Badge } from "@frak-labs/design-system/components/Badge";
import {
    createDataTableColumnHelper,
    DataTable,
} from "@frak-labs/design-system/components/DataTable";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/module/common/component/Button";
import { ConfirmDialog } from "@/module/common/component/ConfirmDialog";
import { sdkActivityQueryOptions, useSetExplorerHidden } from "../api";
import { formatShortDateTime } from "../format";
import { nowrap, wideCell } from "../internal.css";
import { sortSdkActivity } from "../sdkActivity";
import { SdkActivityBadge } from "./StatusBadges";
import { ErrorNotice, Section, TableCard } from "./ui";

const columnHelper = createDataTableColumnHelper<SdkActivityView>();

export function SdkActivitySection() {
    const { t } = useTranslation();
    const { data } = useSuspenseQuery(sdkActivityQueryOptions());
    const merchants = useMemo(
        () => sortSdkActivity(data.merchants),
        [data.merchants]
    );

    return (
        <Section
            description={t("internal.sdkActivity.description", {
                days: data.silenceThresholdDays,
            })}
        >
            <TableCard>
                <SdkActivityTable merchants={merchants} />
            </TableCard>
        </Section>
    );
}

function LastSeenCell({ merchant }: { merchant: SdkActivityView }) {
    const { t, i18n } = useTranslation();
    if (merchant.lastSeenAt) {
        return (
            <Text variant="bodySmall" className={nowrap}>
                {formatShortDateTime(merchant.lastSeenAt, i18n.language)}
            </Text>
        );
    }
    return (
        <Stack space="none" className={nowrap}>
            <Text variant="bodySmall">{t("internal.sdkActivity.never")}</Text>
            <Text variant="caption" color="secondary">
                {t("internal.sdkActivity.watchingSince", {
                    date: formatShortDateTime(
                        merchant.watchStartedAt,
                        i18n.language
                    ),
                })}
            </Text>
        </Stack>
    );
}

function PageCheckCell({ merchant }: { merchant: SdkActivityView }) {
    const { t, i18n } = useTranslation();
    if (!merchant.pageCheck) {
        return (
            <Text variant="bodySmall" color="tertiary">
                —
            </Text>
        );
    }
    return (
        <Stack space="none" className={wideCell}>
            <Text variant="bodySmall">
                {t(
                    `internal.sdkActivity.pageCheck.${merchant.pageCheck.result}`
                )}
            </Text>
            <Text variant="caption" color="secondary">
                {formatShortDateTime(
                    merchant.pageCheck.checkedAt,
                    i18n.language
                )}
            </Text>
        </Stack>
    );
}

function ExplorerCell({ merchant }: { merchant: SdkActivityView }) {
    const { t } = useTranslation();
    if (merchant.explorerHidden) {
        return (
            <Badge variant="warning" size="small">
                {t("internal.sdkActivity.explorer.hidden")}
            </Badge>
        );
    }
    const state = !merchant.explorerEnabled
        ? "off"
        : merchant.hasActiveCampaign
          ? "listed"
          : "notListed";
    return (
        <Text variant="bodySmall">
            {t(`internal.sdkActivity.explorer.${state}`)}
        </Text>
    );
}

function AlertedCell({ merchant }: { merchant: SdkActivityView }) {
    const { t, i18n } = useTranslation();
    if (merchant.silenceAlertedAt) {
        return (
            <Text variant="bodySmall" className={nowrap}>
                {formatShortDateTime(merchant.silenceAlertedAt, i18n.language)}
            </Text>
        );
    }
    return (
        <Text variant="bodySmall" color="tertiary">
            {merchant.hasActiveCampaign
                ? "—"
                : t("internal.sdkActivity.noActiveCampaign")}
        </Text>
    );
}

function SdkActivityTable({ merchants }: { merchants: SdkActivityView[] }) {
    const { t } = useTranslation();

    const columns = useMemo(
        () =>
            columnHelper.columns([
                columnHelper.display({
                    id: "merchant",
                    header: t("internal.sdkActivity.table.merchant"),
                    cell: ({ row }) => (
                        <Stack space="xxs" className={wideCell}>
                            <Text variant="bodySmall" weight="semiBold">
                                {row.original.name}
                            </Text>
                            <Text variant="caption" color="secondary">
                                {row.original.domain}
                            </Text>
                        </Stack>
                    ),
                }),
                columnHelper.display({
                    id: "status",
                    header: t("internal.sdkActivity.table.status"),
                    cell: ({ row }) => (
                        <SdkActivityBadge kind={row.original.status.kind} />
                    ),
                }),
                columnHelper.display({
                    id: "lastSeen",
                    header: t("internal.sdkActivity.table.lastSeen"),
                    cell: ({ row }) => <LastSeenCell merchant={row.original} />,
                }),
                columnHelper.display({
                    id: "pageCheck",
                    header: t("internal.sdkActivity.table.pageCheck"),
                    cell: ({ row }) => (
                        <PageCheckCell merchant={row.original} />
                    ),
                }),
                columnHelper.display({
                    id: "alerted",
                    header: t("internal.sdkActivity.table.alerted"),
                    cell: ({ row }) => <AlertedCell merchant={row.original} />,
                }),
                columnHelper.display({
                    id: "explorer",
                    header: t("internal.sdkActivity.table.explorer"),
                    cell: ({ row }) => <ExplorerCell merchant={row.original} />,
                }),
                columnHelper.display({
                    id: "actions",
                    cell: ({ row }) => (
                        <ExplorerVisibilityAction merchant={row.original} />
                    ),
                    meta: { align: "right" },
                }),
            ]),
        [t]
    );

    return (
        <DataTable
            data={merchants}
            columns={columns}
            getRowId={(merchant) => merchant.merchantId}
            emptyMessage={t("internal.sdkActivity.empty")}
        />
    );
}

function ExplorerVisibilityAction({ merchant }: { merchant: SdkActivityView }) {
    const { t } = useTranslation();
    const [confirming, setConfirming] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const setHidden = useSetExplorerHidden(merchant.merchantId);
    const { explorerHidden } = merchant;
    const busy = explorerHidden && setHidden.isPending;
    const wasBusy = useRef(false);

    // Chromium and Firefox blur a focused button that turns disabled and never restore it.
    useEffect(() => {
        const { activeElement } = document;
        if (
            wasBusy.current &&
            !busy &&
            (!activeElement || activeElement === document.body)
        ) {
            buttonRef.current?.focus();
        }
        wasBusy.current = busy;
    }, [busy]);

    return (
        <Stack space="xs" align="right">
            <Button
                ref={buttonRef}
                variant="ghost"
                size="none"
                loading={busy}
                onClick={() =>
                    explorerHidden
                        ? setHidden.mutate(false)
                        : setConfirming(true)
                }
            >
                {t(
                    explorerHidden
                        ? "internal.sdkActivity.actions.show"
                        : "internal.sdkActivity.actions.hide"
                )}
            </Button>
            {explorerHidden && <ErrorNotice error={setHidden.error} />}
            <ConfirmDialog
                open={confirming}
                onOpenChange={setConfirming}
                title={t("internal.sdkActivity.hide.title", {
                    name: merchant.name,
                })}
                description={t("internal.sdkActivity.hide.description")}
                cancelLabel={t("common.cancel")}
                confirmLabel={t("internal.sdkActivity.hide.confirm")}
                confirmTone="destructive"
                isConfirming={setHidden.isPending}
                error={<ErrorNotice error={setHidden.error} />}
                onConfirm={() =>
                    setHidden.mutate(true, {
                        onSuccess: () => setConfirming(false),
                    })
                }
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    buttonRef.current?.focus();
                }}
            />
        </Stack>
    );
}
