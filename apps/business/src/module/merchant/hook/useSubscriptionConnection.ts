import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authenticatedBackendApi } from "@/api/backendClient";
import { useIsDemoMode } from "@/module/common/atoms/demoMode";
import {
    merchantDetailQueryKey,
    merchantSubscriptionStatusQueryKey,
} from "@/module/merchant/queries/queryKeys";

export type ConnectSubscriptionOutcome =
    | "connected"
    | "invalid_token"
    | "webhook_missing"
    | "unavailable"
    | "failed";

const MIN_TOKEN_LENGTH = 8;
const MAX_TOKEN_LENGTH = 512;

/** Same bounds the backend enforces on the trimmed token. */
export function isSubscriptionTokenSubmittable(token: string): boolean {
    const length = token.trim().length;
    return length >= MIN_TOKEN_LENGTH && length <= MAX_TOKEN_LENGTH;
}

/** 409 covers both a missing order webhook and a non-Shopify platform. */
export function connectOutcomeForStatus(
    status: number
): ConnectSubscriptionOutcome {
    switch (status) {
        case 400:
            return "invalid_token";
        case 409:
            return "webhook_missing";
        case 429:
        case 502:
            return "unavailable";
        default:
            return "failed";
    }
}

function useInvalidateSubscription(merchantId: string) {
    const queryClient = useQueryClient();
    const isDemoMode = useIsDemoMode();

    return () =>
        Promise.all([
            queryClient.invalidateQueries({
                queryKey: merchantDetailQueryKey(merchantId, isDemoMode),
            }),
            queryClient.invalidateQueries({
                queryKey: merchantSubscriptionStatusQueryKey(
                    merchantId,
                    isDemoMode
                ),
            }),
        ]);
}

export function useConnectSubscription({ merchantId }: { merchantId: string }) {
    const isDemoMode = useIsDemoMode();
    const invalidate = useInvalidateSubscription(merchantId);

    return useMutation({
        mutationKey: ["merchant", "subscription", "connect", merchantId],
        mutationFn: async (
            token: string
        ): Promise<ConnectSubscriptionOutcome> => {
            if (isDemoMode) {
                return "connected";
            }

            const { error } = await authenticatedBackendApi
                .merchant({ merchantId })
                .subscriptions.put({
                    provider: "recharge",
                    token: token.trim(),
                });

            return error ? connectOutcomeForStatus(error.status) : "connected";
        },
        onSuccess: async (outcome) => {
            if (outcome === "connected") {
                await invalidate();
            }
        },
    });
}

export function useDisconnectSubscription({
    merchantId,
}: {
    merchantId: string;
}) {
    const isDemoMode = useIsDemoMode();
    const invalidate = useInvalidateSubscription(merchantId);

    return useMutation({
        mutationKey: ["merchant", "subscription", "disconnect", merchantId],
        mutationFn: async () => {
            if (isDemoMode) {
                return;
            }

            const { error } = await authenticatedBackendApi
                .merchant({ merchantId })
                .subscriptions.delete();

            if (error) {
                throw error;
            }
        },
        onSuccess: invalidate,
    });
}
