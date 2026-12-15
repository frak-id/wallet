import { Box } from "@frak-labs/design-system/components/Box";
import { PullToRefresh } from "@frak-labs/design-system/components/PullToRefresh";
import {
    getSafeSession,
    userBalanceQueryOptions,
} from "@frak-labs/wallet-shared";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAppShellScroll } from "@/module/common/component/AppShell";
import { Title } from "@/module/common/component/Title";
import { GameCard } from "@/module/game/component/GameCard";
import { useOpenMoneriumFromLink } from "@/module/monerium/hooks/useOpenMoneriumFromLink";
import { PromotionHomeCard } from "@/module/promotion/component/PromotionHomeCard";
import { PromotionLaunchScreen } from "@/module/promotion/component/PromotionLaunchScreen";
import { Balance } from "@/module/tokens/component/Balance";
import { AddEmailCard } from "@/module/wallet/component/AddEmailCard";
import { DemoAccount } from "@/module/wallet/component/DemoAccount";
import { EarningsSection } from "@/module/wallet/component/EarningsSection";
import { WelcomeCard } from "@/module/wallet/component/WelcomeCard";

type WalletSearch = { open?: "monerium" };

export const Route = createFileRoute("/_wallet/_protected/wallet/")({
    component: WalletPage,
    validateSearch: (search: Record<string, unknown>): WalletSearch =>
        search.open === "monerium" ? { open: "monerium" } : {},
    // Warm the balance in parallel with the route transition. The address is
    // read outside React the same way `_protected.tsx`'s `beforeLoad` does.
    // `void prefetchQuery` (not `ensureQueryData`) so navigation never waits on
    // the network and never rejects: offline, the screen still renders and
    // `useGetUserBalance` surfaces its own loading/error state.
    loader: ({ context }) => {
        const address = getSafeSession()?.address;
        if (!address) return;
        void context.queryClient.prefetchQuery(
            userBalanceQueryOptions(address)
        );
    },
});

function WalletPage() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const scrollRef = useAppShellScroll();
    const { open } = Route.useSearch();
    useOpenMoneriumFromLink(open);

    const handleRefresh = useCallback(async () => {
        // Only refetch queries currently mounted on this page (balance,
        // earnings, etc.) instead of invalidating the entire cache, which
        // would also refetch unrelated screens (settings, history, …).
        await queryClient.refetchQueries({ type: "active" });
    }, [queryClient]);

    return (
        <PullToRefresh scrollContainerRef={scrollRef} onRefresh={handleRefresh}>
            <Box display="flex" flexDirection="column" gap="m">
                <Title size="page">{t("wallet.pageTitle")}</Title>
                <DemoAccount />
                <Balance />
                <PromotionHomeCard />
                <PromotionLaunchScreen />
                <AddEmailCard />
                <GameCard />
                <WelcomeCard />
                <EarningsSection />
            </Box>
        </PullToRefresh>
    );
}
