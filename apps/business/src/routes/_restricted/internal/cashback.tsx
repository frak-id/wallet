import { createFileRoute } from "@tanstack/react-router";
import { DataLoadError } from "@/module/common/component/RouteError";
import { queryClient } from "@/module/common/provider/RootProvider";
import { cashbackRecapQueryOptions } from "@/module/internal/api";
import { CashbackRecap } from "@/module/internal/component/CashbackRecap";

export const Route = createFileRoute("/_restricted/internal/cashback")({
    loader: () => queryClient.ensureQueryData(cashbackRecapQueryOptions()),
    component: CashbackRecap,
    errorComponent: (props) => (
        <DataLoadError {...props} resourceName="cashback recap" />
    ),
});
