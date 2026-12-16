import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CallOut } from "@/module/common/component/CallOut";
import { useMerchant } from "@/module/merchant/hook/useMerchant";
import { useReadOnlyMerchant } from "@/module/merchant/hook/useReadOnlyMerchant";
import { useSubscriptionStatus } from "@/module/merchant/hook/useSubscriptionStatus";
import * as styles from "./subscription-status-banner.css";

/**
 * Merchant-wide warning while the Recharge token is refused: renewals are not
 * counted until the merchant reconnects it from the Connections tab.
 */
export function SubscriptionStatusBanner({
    merchantId,
}: {
    merchantId: string;
}) {
    const { data: merchant } = useMerchant({ merchantId });

    if (merchant?.subscriptionStatus !== "rejected") {
        return null;
    }

    return <RejectedBanner merchantId={merchantId} />;
}

function RejectedBanner({ merchantId }: { merchantId: string }) {
    const { t } = useTranslation();
    const isReadOnly = useReadOnlyMerchant({ merchantId });
    const { data: status } = useSubscriptionStatus({ merchantId });
    const pendingOrders = status?.pendingOrders ?? 0;

    return (
        <CallOut variant="warning" className={styles.banner}>
            {pendingOrders > 0
                ? t("merchantEdit.subscriptions.banner.messageWithOrders", {
                      count: pendingOrders,
                  })
                : t("merchantEdit.subscriptions.banner.message")}
            {!isReadOnly && (
                <Link
                    to="/m/$merchantId/merchant"
                    params={{ merchantId }}
                    className={styles.link}
                >
                    {t("merchantEdit.subscriptions.banner.cta")}
                </Link>
            )}
        </CallOut>
    );
}
