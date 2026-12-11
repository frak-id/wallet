import { Button } from "@frak-labs/design-system/components/Button";
import { ResponsiveModal } from "@frak-labs/design-system/components/ResponsiveModal";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { ShieldIcon } from "@frak-labs/design-system/icons";
import { useTranslation } from "react-i18next";
import { ContentBlock } from "@/module/common/component/ContentBlock";
import { useUpgradeWallet } from "@/module/wallet-upgrade/hook/useUpgradeWallet";

type WalletUpgradeModalProps = {
    onClose: () => void;
};

/** Blocking security update: the only way out is the passkey confirmation. */
export function WalletUpgradeModal({ onClose }: WalletUpgradeModalProps) {
    const { t } = useTranslation();
    const { mutate, isPending, isError } = useUpgradeWallet();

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
                                loading={isPending}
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
