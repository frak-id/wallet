import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import React, { type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    connectOutcomeForStatus,
    isSubscriptionTokenSubmittable,
    useConnectSubscription,
    useDisconnectSubscription,
} from "./useSubscriptionConnection";

const api = vi.hoisted(() => ({
    put: vi.fn(),
    delete: vi.fn(),
}));

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: {
        merchant: () => ({ subscriptions: api }),
    },
}));
vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: () => false,
}));

function setup() {
    const queryClient = new QueryClient({
        defaultOptions: { mutations: { retry: false } },
    });
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) =>
        React.createElement(
            QueryClientProvider,
            { client: queryClient },
            children
        );
    return { wrapper, invalidate };
}

describe("connectOutcomeForStatus", () => {
    it.each([
        [400, "invalid_token"],
        [409, "webhook_missing"],
        [429, "unavailable"],
        [502, "unavailable"],
        [500, "failed"],
    ] as const)("maps %i to %s", (status, outcome) => {
        expect(connectOutcomeForStatus(status)).toBe(outcome);
    });
});

describe("isSubscriptionTokenSubmittable", () => {
    it("measures the trimmed token against the backend bounds", () => {
        expect(isSubscriptionTokenSubmittable("  short  ")).toBe(false);
        expect(isSubscriptionTokenSubmittable("  12345678  ")).toBe(true);
        expect(isSubscriptionTokenSubmittable("x".repeat(512))).toBe(true);
        expect(isSubscriptionTokenSubmittable("x".repeat(513))).toBe(false);
    });
});

describe("useConnectSubscription", () => {
    beforeEach(() => {
        api.put.mockReset();
    });

    it("sends the trimmed token and refreshes the merchant and status queries", async () => {
        api.put.mockResolvedValue({ data: null, error: null });
        const { wrapper, invalidate } = setup();
        const { result } = renderHook(
            () => useConnectSubscription({ merchantId: "m1" }),
            { wrapper }
        );

        const outcome = await result.current.mutateAsync("  rch-token-123  ");

        expect(outcome).toBe("connected");
        expect(api.put).toHaveBeenCalledWith({
            provider: "recharge",
            token: "rch-token-123",
        });
        await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: ["merchant", "m1", "live"],
        });
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: ["merchant", "m1", "subscription-status", "live"],
        });
    });

    it("reports a rejected token without refreshing anything", async () => {
        api.put.mockResolvedValue({
            data: null,
            error: { status: 400, value: "Invalid token" },
        });
        const { wrapper, invalidate } = setup();
        const { result } = renderHook(
            () => useConnectSubscription({ merchantId: "m1" }),
            { wrapper }
        );

        await expect(result.current.mutateAsync("rch-token-123")).resolves.toBe(
            "invalid_token"
        );
        expect(invalidate).not.toHaveBeenCalled();
    });
});

describe("useDisconnectSubscription", () => {
    beforeEach(() => {
        api.delete.mockReset();
    });

    it("refreshes the merchant and status queries once disconnected", async () => {
        api.delete.mockResolvedValue({ data: null, error: null });
        const { wrapper, invalidate } = setup();
        const { result } = renderHook(
            () => useDisconnectSubscription({ merchantId: "m1" }),
            { wrapper }
        );

        await result.current.mutateAsync();

        await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2));
    });

    it("rejects when the backend refuses and refreshes nothing", async () => {
        api.delete.mockResolvedValue({
            data: null,
            error: { status: 403, value: "Forbidden" },
        });
        const { wrapper, invalidate } = setup();
        const { result } = renderHook(
            () => useDisconnectSubscription({ merchantId: "m1" }),
            { wrapper }
        );

        await expect(result.current.mutateAsync()).rejects.toMatchObject({
            status: 403,
        });
        expect(invalidate).not.toHaveBeenCalled();
    });
});
