import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import React, { type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSubscriptionStatus } from "./useSubscriptionStatus";

const { demoMode, getStatus } = vi.hoisted(() => ({
    demoMode: { value: false },
    getStatus: vi.fn(),
}));

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: {
        merchant: vi.fn(() => ({ subscriptions: { get: getStatus } })),
    },
}));

vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: () => demoMode.value,
}));

function wrapper({ children }: { children: ReactNode }) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return React.createElement(
        QueryClientProvider,
        { client: queryClient },
        children
    );
}

describe("useSubscriptionStatus", () => {
    it("reports Recharge connected and healthy in demo mode", async () => {
        demoMode.value = true;
        const { result } = renderHook(
            () => useSubscriptionStatus({ merchantId: "demo" }),
            { wrapper }
        );

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toMatchObject({
            provider: "recharge",
            lastError: null,
            disconnectedAt: null,
            pendingOrders: 0,
        });
        expect(getStatus).not.toHaveBeenCalled();
    });

    it("returns the backend status outside demo mode", async () => {
        demoMode.value = false;
        const status = {
            provider: null,
            lastError: null,
            disconnectedAt: null,
            graceDays: 7,
            pendingOrders: 2,
            oldestPendingAt: null,
        };
        getStatus.mockResolvedValue({ data: status, error: null });
        const { result } = renderHook(
            () => useSubscriptionStatus({ merchantId: "m1" }),
            { wrapper }
        );

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual(status);
    });
});
