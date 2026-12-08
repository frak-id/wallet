import { useQuery } from "@tanstack/react-query";
import { useIsDemoMode } from "@/module/common/atoms/demoMode";
import { merchantQueryOptions } from "@/module/merchant/queries/queryOptions";

/** `fresh` refetches on mount and on window focus even inside the stale time. */
export function useMerchant({
    merchantId,
    fresh = false,
}: {
    merchantId: string;
    fresh?: boolean;
}) {
    const isDemoMode = useIsDemoMode();
    return useQuery({
        ...merchantQueryOptions(merchantId, isDemoMode),
        ...(fresh && {
            refetchOnMount: "always",
            refetchOnWindowFocus: "always",
        }),
    });
}
