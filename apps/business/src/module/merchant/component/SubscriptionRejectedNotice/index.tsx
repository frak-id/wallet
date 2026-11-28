import { Notice } from "@frak-labs/design-system/components/Notice";
import { useTranslation } from "react-i18next";

/** Shown while the stored subscription-provider token is refused or unreadable. */
export function SubscriptionRejectedNotice() {
    const { t } = useTranslation();
    return (
        <Notice tone="warning" role="status">
            {t("merchantEdit.subscriptionRejected")}
        </Notice>
    );
}
