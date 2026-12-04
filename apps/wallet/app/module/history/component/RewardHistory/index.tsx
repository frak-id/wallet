import { Badge } from "@frak-labs/design-system/components/Badge";
import { Card } from "@frak-labs/design-system/components/Card";
import { IconCircle } from "@frak-labs/design-system/components/IconCircle";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import {
    ClockHandsIcon,
    EarningsIcon,
    GiftIcon,
    HourglassIcon,
    LockIcon,
} from "@frak-labs/design-system/icons";
import { vars } from "@frak-labs/design-system/theme";
import {
    formatCurrency,
    type RewardHistoryItem as RewardHistoryItemType,
} from "@frak-labs/wallet-shared";
import { useTranslation } from "react-i18next";
import { ButtonLink } from "@/module/common/component/ButtonLink";
import { Skeleton } from "@/module/common/component/Skeleton";
import { HistoryEntryRow } from "@/module/history/component/HistoryEntryRow";
import { MerchantLogo } from "@/module/history/component/MerchantLogo";
import { useHistory } from "@/module/history/hook/useHistory";
import { formatDayMonth } from "@/module/history/utils/formatDayMonth";
import { formatHistoryDateTime } from "@/module/history/utils/formatHistoryDateTime";
import { pendingReason } from "@/module/history/utils/pendingReason";
import {
    approximately,
    planDisplayEur,
    planProgressKey,
    planRowStatus,
} from "@/module/history/utils/rewardPlan";
import { modalStore } from "@/module/stores/modalStore";
import * as styles from "./index.css";

export function RewardHistoryList() {
    const { t } = useTranslation();
    const { entries, totalCount, isLoading } = useHistory();

    if (isLoading) return <Skeleton count={3} height={110} />;

    if (entries.length === 0) {
        return <RewardHistoryEmpty />;
    }

    return (
        <Card padding="none">
            {entries.slice(0, 5).map((entry) => (
                <HistoryEntryRow key={entry.id} entry={entry} />
            ))}
            {totalCount >= 5 && (
                <Inline space="none" padding="m" align="center">
                    <ButtonLink
                        to="/history"
                        variant="ghost"
                        size="none"
                        fontSize="m"
                        width="auto"
                    >
                        {t("reward.history.seeAll")}
                    </ButtonLink>
                </Inline>
            )}
        </Card>
    );
}

function RewardHistoryEmpty() {
    const { t } = useTranslation();

    return (
        <Card className={styles.emptyLayout}>
            <IconCircle>
                <EarningsIcon color={vars.text.action} />
            </IconCircle>
            <Stack space="xxs">
                <Text variant="body" weight="semiBold" as="h3">
                    {t("reward.history.emptyTitle")}
                </Text>
                <Text variant="bodySmall" color="tertiary">
                    {t("reward.history.emptyDescription")}
                </Text>
            </Stack>
            <ButtonLink
                to="/explorer"
                variant="secondary"
                size="small"
                width="auto"
            >
                {t("reward.history.discover")}
            </ButtonLink>
        </Card>
    );
}

export function RewardHistoryItem({ item }: { item: RewardHistoryItemType }) {
    const { t, i18n } = useTranslation();
    const locale = i18n.language;
    const amount = formatCurrency(planDisplayEur(item), "EUR", locale);
    const lostPlan =
        item.plan && (item.status === "cancelled" || item.status === "expired");
    const displayAmount = approximately(
        lostPlan ? amount : `+${amount}`,
        item.plan?.estimated ?? false
    );
    const purchaseAmount = item.purchase
        ? `-${formatCurrency(item.purchase.amount, item.purchase.currency, locale)}`
        : undefined;

    return (
        <button
            type="button"
            className={styles.itemButton}
            onClick={() =>
                modalStore.getState().openModal({ id: "rewardDetail", item })
            }
        >
            <Inline space="m" padding="m" fill>
                <MerchantLogoWithBadge
                    merchant={item.merchant}
                    status={item.status}
                    role={item.role}
                />
                <Inline space="m" align="space-between" fill>
                    <Stack space="xxs" className={styles.itemInfo}>
                        <Inline space="xs" alignY="center">
                            <Text variant="body" weight="medium">
                                {item.merchant.name}
                            </Text>
                            {item.role === "welcome_bonus" && (
                                <Badge variant="success" size="small">
                                    {t("reward.frakBonus.label")}
                                </Badge>
                            )}
                            {item.role === "winner" && (
                                <Badge variant="success" size="small">
                                    {t("reward.gamePrize.label")}
                                </Badge>
                            )}
                        </Inline>
                        <Stack space="none">
                            <Text variant="bodySmall" color="secondary">
                                {formatHistoryDateTime(
                                    item.createdAt,
                                    locale,
                                    t
                                )}
                            </Text>
                            {item.plan && (
                                <Text variant="bodySmall" color="secondary">
                                    {t(planProgressKey(item.plan), {
                                        count: item.plan.stepsEarned,
                                        total: item.plan.stepsTotal,
                                    })}
                                </Text>
                            )}
                            {item.status !== "consumed" && (
                                <Text
                                    variant="bodySmall"
                                    color={
                                        item.status === "pending"
                                            ? "warning"
                                            : "secondary"
                                    }
                                    className={styles.statusText}
                                >
                                    <StatusLabel item={item} />
                                </Text>
                            )}
                        </Stack>
                    </Stack>
                    <Stack
                        space="xxs"
                        align="right"
                        justify={purchaseAmount ? "space-between" : "end"}
                    >
                        {purchaseAmount && (
                            <Text variant="body">{purchaseAmount}</Text>
                        )}
                        <DisplayAmount
                            amount={displayAmount}
                            status={item.status}
                        />
                    </Stack>
                </Inline>
            </Inline>
        </button>
    );
}

function StatusLabel({ item }: { item: RewardHistoryItemType }) {
    const { t, i18n } = useTranslation();
    const reason = rowStatus(item);
    if (!reason) return t(`reward.status.${item.status}`);

    switch (reason.kind) {
        case "purchase":
            return t("reward.status.pending");
        case "payout":
            return t("reward.pending.onItsWay");
        case "inProgress":
            return t("reward.plan.status.inProgress");
        case "locked":
            return t("reward.status.locked");
        case "date":
            return t("reward.pending.availableOn", {
                date: formatDayMonth(reason.availableAt, i18n.language),
            });
    }
}

function rowStatus(item: RewardHistoryItemType) {
    const waiting = ["pending", "locked", "settled"].includes(item.status);
    if (item.plan && waiting) return planRowStatus(item.plan);
    return item.status === "pending" ? pendingReason(item) : undefined;
}

function MerchantLogoWithBadge({
    merchant,
    status,
    role,
}: {
    merchant: RewardHistoryItemType["merchant"];
    status: RewardHistoryItemType["status"];
    role: RewardHistoryItemType["role"];
}) {
    return (
        <div className={styles.merchantLogoWrapper}>
            <MerchantLogo merchant={merchant} />
            <StatusBadge status={status} role={role} />
        </div>
    );
}

const displayAmountIcons: Partial<
    Record<
        RewardHistoryItemType["status"],
        typeof HourglassIcon | typeof LockIcon
    >
> = {
    settled: HourglassIcon,
    pending: LockIcon,
    locked: LockIcon,
};

function DisplayAmount({
    amount,
    status,
}: {
    amount: string;
    status: RewardHistoryItemType["status"];
}) {
    const Icon = displayAmountIcons[status];
    const color = status === "consumed" ? "success" : "disabled";
    return (
        <Inline space="xxs" alignY="center" wrap={false}>
            {Icon && <Icon color={vars.text.secondary} />}
            <Text variant="bodySmall" color={color}>
                {amount}
            </Text>
        </Inline>
    );
}

const badgeIcons: Record<
    "settled" | "pending" | "locked",
    typeof ClockHandsIcon | typeof LockIcon
> = {
    settled: ClockHandsIcon,
    pending: LockIcon,
    locked: LockIcon,
};

function StatusBadge({
    status,
    role,
}: {
    status: RewardHistoryItemType["status"];
    role: RewardHistoryItemType["role"];
}) {
    // Welcome bonuses and game prizes always carry the gift accent, regardless of status.
    if (role === "welcome_bonus" || role === "winner") {
        return (
            <div className={styles.badge}>
                <div className={styles.badgeInner({ status: "bonus" })}>
                    <GiftIcon
                        color={vars.surface.background}
                        width={12}
                        height={12}
                    />
                </div>
            </div>
        );
    }

    if (status !== "settled" && status !== "pending" && status !== "locked") {
        return null;
    }

    const Icon = badgeIcons[status];
    return (
        <div className={styles.badge}>
            <div className={styles.badgeInner({ status })}>
                <Icon color={vars.surface.background} width={12} height={12} />
            </div>
        </div>
    );
}
