import { useQuery } from "@tanstack/react-query";
import { authenticatedBackendApi } from "@/api/backendClient";
import { useIsDemoMode } from "@/module/common/atoms/demoMode";
import { merchantSubscriptionStatusQueryKey } from "@/module/merchant/queries/queryKeys";

export type SubscriptionConnectionStatus = {
    provider: "recharge" | null;
    lastError: { at: string } | null;
    disconnectedAt: string | null;
    graceDays: number;
    pendingOrders: number;
    oldestPendingAt: string | null;
};

export function useSubscriptionStatus({ merchantId }: { merchantId: string }) {
    const isDemoMode = useIsDemoMode();

    return useQuery({
        enabled: !!merchantId,
        queryKey: merchantSubscriptionStatusQueryKey(merchantId, isDemoMode),
        queryFn: async (): Promise<SubscriptionConnectionStatus> => {
            if (isDemoMode) {
                return {
                    provider: "recharge",
                    lastError: null,
                    disconnectedAt: null,
                    graceDays: 7,
                    pendingOrders: 0,
                    oldestPendingAt: null,
                };
            }

            const { data, error } = await authenticatedBackendApi
                .merchant({ merchantId })
                .subscriptions.get();

            if (error || !data) {
                throw new Error("Failed to fetch subscription status");
            }

            return data;
        },
    });
}
