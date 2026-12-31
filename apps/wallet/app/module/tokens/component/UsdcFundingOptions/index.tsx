import { currentStablecoins, isRunningInProd } from "@frak-labs/app-essentials";
import { IS_TAURI } from "@frak-labs/app-essentials/utils/platform";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { type BalanceItem, ExternalLink } from "@frak-labs/wallet-shared";
import { useTranslation } from "react-i18next";
import { isAddressEqual, parseUnits } from "viem";

type Props = {
    amount?: string;
    token: Pick<BalanceItem, "token" | "decimals" | "rawBalance">;
};

export function UsdcFundingOptions({ amount, token }: Props) {
    const { t } = useTranslation();
    if (
        !isRunningInProd ||
        IS_TAURI ||
        !isAddressEqual(token.token, currentStablecoins.usdc) ||
        token.decimals !== 6 ||
        !amount ||
        !/^(?:\d+|\d*\.\d{1,6})$/.test(amount) ||
        !/^0x[0-9a-f]+$/i.test(token.rawBalance) ||
        parseUnits(amount, 6) <= BigInt(token.rawBalance)
    ) {
        return null;
    }

    return (
        <details>
            <summary>{t("wallet.tokens.fundingTitle")}</summary>
            <Stack space="xs">
                <Text variant="caption" color="secondary">
                    {t("wallet.tokens.fundingNotice")}
                </Text>
                <ExternalLink href="https://www.bitpont.com/swap/arbitrum/eth/usdc/#swap-workspace">
                    {t("wallet.tokens.swapArbitrumEth")}
                </ExternalLink>
                <ExternalLink href="https://www.bitpont.com/bridge/base/usdc/arbitrum/usdc/#bridgeTicket">
                    {t("wallet.tokens.bridgeBaseUsdc")}
                </ExternalLink>
                <ExternalLink href="https://www.bitpont.com/bridge/evm-56/usdc/arbitrum/usdc/#bridgeTicket">
                    {t("wallet.tokens.bridgeBnbUsdc")}
                </ExternalLink>
                <ExternalLink href="https://www.bitpont.com/bridge/optimism/usdc/arbitrum/usdc/#bridgeTicket">
                    {t("wallet.tokens.bridgeOptimismUsdc")}
                </ExternalLink>
            </Stack>
        </details>
    );
}
