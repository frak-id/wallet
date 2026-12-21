import { Spread } from "@frak-labs/design-system/components/Spread";
import { Stack } from "@frak-labs/design-system/components/Stack";
import {
    Tabs,
    TabsList,
    TabsTrigger,
} from "@frak-labs/design-system/components/Tabs";
import { RefreshIcon } from "@frak-labs/design-system/icons";
import {
    createFileRoute,
    Link,
    Outlet,
    redirect,
    useLocation,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { isDemoMode } from "@/config/auth";
import { Button } from "@/module/common/component/Button";
import { PageShell } from "@/module/common/component/PageShell";
import { pageNav } from "@/module/common/i18n/pageLabel";
import { queryClient } from "@/module/common/provider/RootProvider";
import { useRefreshInternal } from "@/module/internal/api";
import { ErrorNotice } from "@/module/internal/component/ui";
import { myMerchantsQueryOptions } from "@/module/merchant/queries/queryOptions";

const TABS = [
    { value: "game", to: "/internal/game", page: "internalGame" },
    { value: "bank", to: "/internal/bank", page: "internalBank" },
    {
        value: "cashback",
        to: "/internal/cashback",
        page: "internalCashback",
    },
    {
        value: "promotions",
        to: "/internal/promotions",
        page: "internalPromotions",
    },
    {
        value: "sdk-activity",
        to: "/internal/sdk-activity",
        page: "internalSdkActivity",
    },
    { value: "lookup", to: "/internal/lookup", page: "internalLookup" },
    {
        value: "setup-code",
        to: "/internal/setup-code",
        page: "internalSetupCode",
    },
] as const;

export const Route = createFileRoute("/_restricted/internal")({
    // The whole section is platform-admin only; the backend enforces it on every route too.
    beforeLoad: async () => {
        const my = await queryClient.ensureQueryData(
            myMerchantsQueryOptions(isDemoMode())
        );
        if (!my.isPlatformAdmin) {
            throw redirect({ to: "/dashboard", replace: true });
        }
    },
    component: InternalLayout,
});

function InternalLayout() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const refresh = useRefreshInternal();
    const active =
        TABS.find((tab) => pathname.startsWith(tab.to))?.value ?? "game";

    return (
        <PageShell page="internal" space="l">
            <Stack space="s">
                <Spread space="m" align="top">
                    <Tabs value={active}>
                        <TabsList variant="navigation">
                            {TABS.map((tab) => (
                                <TabsTrigger
                                    key={tab.value}
                                    value={tab.value}
                                    variant="navigation"
                                    asChild
                                >
                                    <Link to={tab.to}>
                                        {pageNav(t, tab.page)}
                                    </Link>
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                    <Button
                        variant="secondary"
                        size="small"
                        icon={<RefreshIcon width={16} height={16} />}
                        loading={refresh.isPending}
                        onClick={() => refresh.mutate()}
                    >
                        {t("internal.refresh")}
                    </Button>
                </Spread>
                <ErrorNotice error={refresh.error} />
            </Stack>
            <Outlet />
        </PageShell>
    );
}
