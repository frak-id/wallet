import type { ExplorerMerchantItem } from "@frak-labs/backend-elysia/orchestration/schemas";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
    EXPLORER_DEFAULT_PAGE,
    explorerMerchantsQueryOptions,
} from "@/module/explorer/hook/useGetExplorerMerchants";

export type LivePromotion = NonNullable<ExplorerMerchantItem["promotion"]>;

/** The promotion the Explorer list carries, or null once its end has passed on this device's clock. */
export function livePromotionOf(
    merchants: readonly Pick<ExplorerMerchantItem, "promotion">[],
    now: number
): LivePromotion | null {
    return (
        merchants.find(
            (merchant) =>
                merchant.promotion &&
                Date.parse(merchant.promotion.endsAt) > now
        )?.promotion ?? null
    );
}

/** `freshOnly` ignores the list restored from a previous session until it has been refetched. */
export function useLivePromotion({ freshOnly = false } = {}) {
    const { data, dataUpdatedAt } = useQuery(
        explorerMerchantsQueryOptions(EXPLORER_DEFAULT_PAGE)
    );
    const promotion = useMemo(
        () => livePromotionOf(data?.merchants ?? [], Date.now()),
        [data?.merchants]
    );
    // Only a fetch since this page load counts: a failed refetch keeps the restored list's older timestamp.
    return freshOnly && dataUpdatedAt < performance.timeOrigin
        ? null
        : promotion;
}
