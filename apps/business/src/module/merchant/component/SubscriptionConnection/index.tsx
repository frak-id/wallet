import { Button } from "@frak-labs/design-system/components/Button";
import { Input } from "@frak-labs/design-system/components/Input";
import { Notice } from "@frak-labs/design-system/components/Notice";
import { Spinner } from "@frak-labs/design-system/components/Spinner";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/module/common/component/Badge";
import { Button as BusinessButton } from "@/module/common/component/Button";
import { ConfirmDialog } from "@/module/common/component/ConfirmDialog";
import { EditCard } from "@/module/common/component/EditCard";
import {
    DetailCell,
    DetailCells,
} from "@/module/merchant/component/DetailCell";
import {
    usePurchaseWebhookStatus,
    type WebhookStatus,
} from "@/module/merchant/hook/usePurchaseWebhookStatus";
import {
    type ConnectSubscriptionOutcome,
    isSubscriptionTokenSubmittable,
    useConnectSubscription,
    useDisconnectSubscription,
} from "@/module/merchant/hook/useSubscriptionConnection";
import {
    type SubscriptionConnectionStatus,
    useSubscriptionStatus,
} from "@/module/merchant/hook/useSubscriptionStatus";

const connectErrorKeys = {
    invalid_token: "merchantEdit.subscriptions.errors.invalidToken",
    webhook_missing: "merchantEdit.subscriptions.errors.webhookMissing",
    unavailable: "merchantEdit.subscriptions.errors.unavailable",
    failed: "merchantEdit.subscriptions.errors.failed",
} as const satisfies Record<
    Exclude<ConnectSubscriptionOutcome, "connected">,
    string
>;

/**
 * Recharge connection card of the Connections tab. Only Shopify stores can
 * connect: the backend refuses any other platform, so the form is replaced by
 * an explanation instead of failing on submit.
 */
export function SubscriptionConnection({
    merchantId,
    isReadOnly,
}: {
    merchantId: string;
    isReadOnly: boolean;
}) {
    const { t } = useTranslation();
    const { data: status, isError } = useSubscriptionStatus({ merchantId });
    const { data: webhookStatus, isError: isWebhookError } =
        usePurchaseWebhookStatus({ merchantId });
    const failed = isError || isWebhookError;

    return (
        <EditCard
            title={t("merchantEdit.subscriptions.title")}
            description={t("merchantEdit.subscriptions.description")}
        >
            {failed && (
                <Notice tone="error" role="alert">
                    {t("merchantEdit.subscriptions.loadFailed")}
                </Notice>
            )}
            {!failed && !(status && webhookStatus) && <Spinner />}
            {!failed && status && webhookStatus && (
                <Connection
                    merchantId={merchantId}
                    status={status}
                    isReadOnly={isReadOnly}
                    availability={availabilityOf(webhookStatus)}
                />
            )}
        </EditCard>
    );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The span after an explicit disconnect in which reconnecting still counts the orders received meanwhile. */
function reconnectWindowOf(
    status: SubscriptionConnectionStatus
): { disconnectedOn: Date; deadline: Date } | null {
    if (status.provider !== null || !status.disconnectedAt) return null;
    const disconnectedOn = new Date(status.disconnectedAt);
    if (Number.isNaN(disconnectedOn.getTime())) return null;
    const deadline = new Date(
        disconnectedOn.getTime() + status.graceDays * DAY_MS
    );
    return deadline.getTime() > Date.now()
        ? { disconnectedOn, deadline }
        : null;
}

/** Pending orders are only worth showing while the oldest one can still be counted: past the grace window the next run gives it up. */
function hasRecoverableOrders(status: SubscriptionConnectionStatus): boolean {
    if (!status.oldestPendingAt) return false;
    const oldest = Date.parse(status.oldestPendingAt);
    return (
        Number.isFinite(oldest) &&
        oldest + status.graceDays * DAY_MS > Date.now()
    );
}

/** Orders waiting on a rejected token or on a reconnection; none when the connection is healthy. */
function waitingOrdersOf(status: SubscriptionConnectionStatus): number {
    if (status.provider !== null) {
        return status.lastError ? status.pendingOrders : 0;
    }
    return status.disconnectedAt && hasRecoverableOrders(status)
        ? status.pendingOrders
        : 0;
}

type ConnectMode = "connect" | "reconnect" | "replace";

function modeOf(status: SubscriptionConnectionStatus): ConnectMode {
    if (status.provider === null) {
        return reconnectWindowOf(status) ? "reconnect" : "connect";
    }
    return status.lastError ? "reconnect" : "replace";
}

type Availability = "available" | "needsWebhook" | "unsupportedPlatform";

function availabilityOf(webhookStatus: WebhookStatus): Availability {
    if (!webhookStatus.setup) return "needsWebhook";
    return webhookStatus.platform === "shopify"
        ? "available"
        : "unsupportedPlatform";
}

function Connection({
    merchantId,
    status,
    isReadOnly,
    availability,
}: {
    merchantId: string;
    status: SubscriptionConnectionStatus;
    isReadOnly: boolean;
    availability: Availability;
}) {
    const { t, i18n } = useTranslation();
    const connected = status.provider !== null;
    const rejected = connected && status.lastError !== null;
    const reconnectWindow = reconnectWindowOf(status);

    return (
        <Stack space="m">
            {(connected || availability === "available") && (
                <ConnectionStatus
                    status={status}
                    waitingOrders={waitingOrdersOf(status)}
                />
            )}
            {rejected && (
                <Notice tone="warning" role="status">
                    {t("merchantEdit.subscriptionRejected")}
                </Notice>
            )}
            {reconnectWindow && (
                <Notice tone="neutral" role="status">
                    {t("merchantEdit.subscriptions.disconnectedNotice", {
                        disconnectedOn:
                            reconnectWindow.disconnectedOn.toLocaleString(
                                i18n.language
                            ),
                        deadline: reconnectWindow.deadline.toLocaleString(
                            i18n.language
                        ),
                    })}
                </Notice>
            )}
            {!connected && availability === "needsWebhook" && (
                <Notice tone="info">
                    {t("merchantEdit.subscriptions.needsWebhook")}
                </Notice>
            )}
            {!connected && availability === "unsupportedPlatform" && (
                <Notice tone="info">
                    {t("merchantEdit.subscriptions.unsupportedPlatform")}
                </Notice>
            )}
            {!isReadOnly && availability === "available" && (
                <ConnectForm merchantId={merchantId} mode={modeOf(status)} />
            )}
            {!isReadOnly && connected && (
                <DisconnectButton merchantId={merchantId} />
            )}
        </Stack>
    );
}

function ConnectionStatus({
    status,
    waitingOrders,
}: {
    status: SubscriptionConnectionStatus;
    waitingOrders: number;
}) {
    const { t, i18n } = useTranslation();
    const rejectedAt = status.lastError
        ? new Date(status.lastError.at)
        : undefined;

    return (
        <DetailCells>
            <DetailCell
                label={t("merchantEdit.subscriptions.status")}
                value={
                    status.provider === null ? (
                        <Badge variant="secondary">
                            {t("merchantEdit.subscriptions.notConnected")}
                        </Badge>
                    ) : status.lastError ? (
                        <Badge variant="warning">
                            {t("merchantEdit.subscriptions.rejected")}
                        </Badge>
                    ) : (
                        <Badge variant="success">
                            {t("merchantEdit.subscriptions.connected")}
                        </Badge>
                    )
                }
            />
            {rejectedAt && !Number.isNaN(rejectedAt.getTime()) && (
                <DetailCell
                    label={t("merchantEdit.subscriptions.rejectedOn")}
                    value={rejectedAt.toLocaleString(i18n.language)}
                />
            )}
            {waitingOrders > 0 && (
                <DetailCell
                    label={t("merchantEdit.subscriptions.pendingOrders")}
                    value={waitingOrders}
                />
            )}
        </DetailCells>
    );
}

function ConnectForm({
    merchantId,
    mode,
}: {
    merchantId: string;
    mode: ConnectMode;
}) {
    const { t } = useTranslation();
    const [token, setToken] = useState("");
    const connect = useConnectSubscription({ merchantId });

    const outcome = connect.isError ? "failed" : connect.data;
    const errorKey =
        outcome && outcome !== "connected" ? connectErrorKeys[outcome] : null;

    const submit = () =>
        connect.mutate(token, {
            onSuccess: (result) => {
                if (result === "connected") setToken("");
            },
        });

    return (
        <Stack space="m">
            <Input
                type="password"
                variant="bare"
                tone="muted"
                autoComplete="off"
                disabled={connect.isPending}
                error={outcome === "invalid_token"}
                label={t("merchantEdit.subscriptions.tokenLabel")}
                hint={t("merchantEdit.subscriptions.tokenHint")}
                value={token}
                onChange={(event) => {
                    connect.reset();
                    setToken(event.target.value);
                }}
            />
            {errorKey && (
                <Notice tone="error" role="alert">
                    {t(errorKey)}
                </Notice>
            )}
            <div>
                <Button
                    type="button"
                    variant="primary"
                    size="small"
                    width="auto"
                    loading={connect.isPending}
                    disabled={
                        connect.isPending ||
                        !isSubscriptionTokenSubmittable(token)
                    }
                    onClick={submit}
                >
                    {t(`merchantEdit.subscriptions.actions.${mode}`)}
                </Button>
            </div>
        </Stack>
    );
}

function DisconnectButton({ merchantId }: { merchantId: string }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const disconnect = useDisconnectSubscription({ merchantId });

    return (
        <div>
            <BusinessButton
                variant="secondary"
                size="small"
                onClick={() => setOpen(true)}
            >
                {t("merchantEdit.subscriptions.actions.disconnect")}
            </BusinessButton>
            <ConfirmDialog
                open={open}
                onOpenChange={(next) => {
                    setOpen(next);
                    if (!next) disconnect.reset();
                }}
                title={t("merchantEdit.subscriptions.disconnectDialog.title")}
                description={t(
                    "merchantEdit.subscriptions.disconnectDialog.description"
                )}
                cancelLabel={t("merchantEdit.editMerchant.cancel")}
                confirmLabel={t(
                    "merchantEdit.subscriptions.actions.disconnect"
                )}
                confirmTone="destructive"
                isConfirming={disconnect.isPending}
                error={
                    disconnect.isError && (
                        <Notice tone="error" role="alert">
                            {t("merchantEdit.subscriptions.errors.disconnect")}
                        </Notice>
                    )
                }
                onConfirm={() =>
                    disconnect.mutate(undefined, {
                        onSuccess: () => setOpen(false),
                    })
                }
            />
        </div>
    );
}
