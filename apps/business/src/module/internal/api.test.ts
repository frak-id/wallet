import {
    QueryClient,
    QueryClientProvider,
    QueryObserver,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const { playersGet, explorerPut, merchantsRoute } = vi.hoisted(() => {
    const explorerPut = vi.fn(async (_body: { hidden: boolean }) => ({
        data: { id: "m1" },
        error: null,
    }));
    return {
        playersGet: vi.fn(async () => ({
            data: { source: "live", computedAt: new Date(), players: [] },
            error: null,
        })),
        explorerPut,
        merchantsRoute: vi.fn((_params: { merchantId: string }) => ({
            explorer: { put: explorerPut },
        })),
    };
});

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: {
        internal: {
            game: () => ({ players: { get: playersGet } }),
            merchants: merchantsRoute,
        },
    },
}));

import {
    gamePlayersQueryOptions,
    internalKeys,
    useRefreshInternal,
    useSetExplorerHidden,
} from "./api";

const queryOf = (fresh: boolean) => ({ query: fresh ? { fresh: true } : {} });

describe("gamePlayersQueryOptions", () => {
    it("reads the cached count when polled and recounts once invalidated", async () => {
        const client = new QueryClient();
        const observer = new QueryObserver(
            client,
            gamePlayersQueryOptions("game-1")
        );
        const unsubscribe = observer.subscribe(() => {});
        await vi.waitFor(() => expect(playersGet).toHaveBeenCalledTimes(1));
        expect(playersGet).toHaveBeenLastCalledWith(queryOf(false));

        await client.refetchQueries({ queryKey: internalKeys.all });
        expect(playersGet).toHaveBeenLastCalledWith(queryOf(false));

        await client.invalidateQueries({ queryKey: internalKeys.all });
        expect(playersGet).toHaveBeenLastCalledWith(queryOf(true));
        unsubscribe();
    });
});

describe("useSetExplorerHidden", () => {
    function setup() {
        const client = new QueryClient();
        client.setQueryData(internalKeys.sdkActivity, []);
        client.setQueryData(internalKeys.promotionMerchants, []);
        client.setQueryData(["merchant", "m1", "live"], { cached: true });
        client.setQueryData(["merchant", "m2", "live"], { cached: true });
        client.setQueryData(["merchant", "my", "live"], { cached: true });
        client.setQueryData(internalKeys.bank, { cached: true });
        const wrapper = ({ children }: { children: ReactNode }) =>
            createElement(QueryClientProvider, { client }, children);
        const { result } = renderHook(() => useSetExplorerHidden("m1"), {
            wrapper,
        });
        return { client, result };
    }

    it.each([true, false])(
        "puts { hidden: %s } on the merchant's explorer route",
        async (hidden) => {
            const { result } = setup();

            await act(() => result.current.mutateAsync(hidden));

            expect(merchantsRoute).toHaveBeenLastCalledWith({
                merchantId: "m1",
            });
            expect(explorerPut).toHaveBeenLastCalledWith({ hidden });
        }
    );

    it("refreshes the list, the brand picker and this merchant only", async () => {
        const { client, result } = setup();

        await act(() => result.current.mutateAsync(true));

        const invalidated = (key: readonly unknown[]) =>
            client.getQueryState(key)?.isInvalidated;
        expect(invalidated(internalKeys.sdkActivity)).toBe(true);
        expect(invalidated(internalKeys.promotionMerchants)).toBe(true);
        expect(invalidated(["merchant", "m1", "live"])).toBe(true);
        expect(invalidated(["merchant", "m2", "live"])).toBe(false);
        expect(invalidated(["merchant", "my", "live"])).toBe(false);
        expect(invalidated(internalKeys.bank)).toBe(false);
    });
});

describe("useRefreshInternal", () => {
    it("invalidates the Internal page's queries and nothing else", async () => {
        const client = new QueryClient();
        client.setQueryData(internalKeys.bank, { cached: true });
        client.setQueryData(["merchant", "my"], { cached: true });
        const wrapper = ({ children }: { children: ReactNode }) =>
            createElement(QueryClientProvider, { client }, children);
        const { result } = renderHook(() => useRefreshInternal(), {
            wrapper,
        });

        await act(() => result.current.mutateAsync());

        expect(client.getQueryState(internalKeys.bank)?.isInvalidated).toBe(
            true
        );
        expect(client.getQueryState(["merchant", "my"])?.isInvalidated).toBe(
            false
        );
    });
});
