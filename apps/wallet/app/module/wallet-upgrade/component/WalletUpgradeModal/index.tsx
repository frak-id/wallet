import { Button } from "@frak-labs/design-system/components/Button";
import { ResponsiveModal } from "@frak-labs/design-system/components/ResponsiveModal";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ShieldIcon } from "@frak-labs/design-system/icons";
import { selectSession, sessionStore } from "@frak-labs/wallet-shared";
import { useIsMutating } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { ContentBlock } from "@/module/common/component/ContentBlock";
import { useUpgradeWallet } from "@/module/wallet-upgrade/hook/useUpgradeWallet";
import { useWalletUpgradeNeeded } from "@/module/wallet-upgrade/hook/useWalletUpgradeNeeded";
import { walletUpgradeKey } from "@/module/wallet-upgrade/queryKeys/walletUpgrade";
import { getLocalPasskey } from "@/module/wallet-upgrade/utils/localPasskey";

type WalletUpgradeModalProps = {
    onClose: () => void;
};

/** Blocking security update: the only way out is the passkey confirmation. */
export function WalletUpgradeModal({ onClose }: WalletUpgradeModalProps) {
    const { t } = useTranslation();
    const { mutate, isPending, isError } = useUpgradeWallet();
    const inFlight =
        useIsMutating({ mutationKey: walletUpgradeKey.upgrade }) > 0;
    const hasLocalPasskey =
        getLocalPasskey(useStore(sessionStore, selectSession)) !== null;
    const { data: needed } = useWalletUpgradeNeeded();

    // A logout or an upgrade landed elsewhere must not leave the lock up
    useEffect(() => {
        if (!hasLocalPasskey || needed === false) onClose();
    }, [hasLocalPasskey, needed, onClose]);

    return (
        <ResponsiveModal
            open={true}
            onOpenChange={() => {}}
            dismissible={false}
            title={t("wallet.upgrade.title")}
            description={t("wallet.upgrade.description")}
        >
            <Stack space="m" padding="m">
                <ContentBlock
                    icon={<ShieldIcon />}
                    title={t("wallet.upgrade.title")}
                    description={t("wallet.upgrade.description")}
                    footer={
                        <>
                            {isError && (
                                <Text as="p" variant="bodySmall" color="error">
                                    {t("wallet.upgrade.error")}
                                </Text>
                            )}
                            <Button
                                loading={isPending || inFlight}
                                onClick={() =>
                                    mutate(undefined, { onSuccess: onClose })
                                }
                            >
                                {isError
                                    ? t("wallet.upgrade.retry")
                                    : t("wallet.upgrade.action")}
                            </Button>
                        </>
                    }
                />
            </Stack>
        </ResponsiveModal>
    );
}
