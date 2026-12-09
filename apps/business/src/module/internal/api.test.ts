import {
    QueryClient,
    QueryClientProvider,
    QueryObserver,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const { playersGet } = vi.hoisted(() => ({
    playersGet: vi.fn(async () => ({
        data: { source: "live", computedAt: new Date(), players: [] },
        error: null,
    })),
}));

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: {
        internal: { game: () => ({ players: { get: playersGet } }) },
    },
}));

import {
    gamePlayersQueryOptions,
    internalKeys,
    useRefreshInternal,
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
