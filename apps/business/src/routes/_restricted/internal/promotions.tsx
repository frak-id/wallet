import { createFileRoute } from "@tanstack/react-router";
import { DataLoadError } from "@/module/common/component/RouteError";
import { queryClient } from "@/module/common/provider/RootProvider";
import {
    promotionMerchantsQueryOptions,
    promotionsQueryOptions,
} from "@/module/internal/api";
import { PromotionsSection } from "@/module/internal/component/PromotionsSection";

export const Route = createFileRoute("/_restricted/internal/promotions")({
    loader: () =>
        Promise.all([
            queryClient.ensureQueryData(promotionsQueryOptions()),
            queryClient.ensureQueryData(promotionMerchantsQueryOptions()),
        ]),
    component: PromotionsSection,
    errorComponent: (props) => (
        <DataLoadError {...props} resourceName="promotions" />
    ),
});
