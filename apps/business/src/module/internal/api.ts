import type {
    DrawRejectionReason,
    GameStatus,
} from "@frak-labs/backend-elysia/domain/game/schemas";
import type {
    CreateGameInput,
    CreatePromotionInput,
    PublishSignupRuleInput,
    UpdatePromotionInput,
} from "@frak-labs/backend-elysia/orchestration/schemas";
import {
    queryOptions,
    useMutation,
    useQueryClient,
} from "@tanstack/react-query";
import { authenticatedBackendApi } from "@/api/backendClient";
import { merchantByIdQueryKey } from "@/module/merchant/queries/queryKeys";

const api = () => authenticatedBackendApi.internal;

/** Eden's `{ data, error }`, thrown as the error itself so callers can read its typed body. */
function unwrap<T>({ data, error }: { data: T | null; error: unknown }): T {
    if (error) throw error;
    if (data === null) throw new Error("Empty response");
    return data;
}

export const internalKeys = {
    all: ["internal"] as const,
    game: ["internal", "game"] as const,
    setup: ["internal", "game", "setup"] as const,
    games: ["internal", "game", "list"] as const,
    gameDetail: (gameId: string) => ["internal", "game", gameId] as const,
    players: (gameId: string) =>
        ["internal", "game", gameId, "players"] as const,
    draw: (gameId: string) => ["internal", "game", gameId, "draw"] as const,
    verify: (gameId: string) => ["internal", "game", gameId, "verify"] as const,
    lookup: (query: string) => ["internal", "lookup", query] as const,
    bank: ["internal", "bank"] as const,
    cashback: ["internal", "cashback"] as const,
    promotions: ["internal", "promotions"] as const,
    promotionMerchants: ["internal", "promotions", "merchants"] as const,
    sdkActivity: ["internal", "sdk-activity"] as const,
};

/** How often the live player count refreshes; the backend serves one count for 30 s. */
export const LIVE_REFRESH_MS = 30_000;

export const gameSetupQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.setup,
        queryFn: async () => unwrap(await api().game.setup.get()),
    });

export const gamesQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.games,
        queryFn: async () => unwrap(await api().game.get()).games,
        refetchInterval: LIVE_REFRESH_MS,
    });

export const gamePlayersQueryOptions = (gameId: string) =>
    queryOptions({
        queryKey: internalKeys.players(gameId),
        // Polling reads the backend's 30 s count; an invalidation (refresh, a draw move) recounts.
        queryFn: async ({ client, queryKey }) => {
            const fresh = client.getQueryState(queryKey)?.isInvalidated;
            return unwrap(
                await api()
                    .game({ gameId })
                    .players.get({ query: fresh ? { fresh: true } : {} })
            );
        },
        refetchInterval: LIVE_REFRESH_MS,
    });

/** Refetches every Internal query on screen; the others refetch when next shown. */
export function useRefreshInternal() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () =>
            queryClient.invalidateQueries(
                { queryKey: internalKeys.all },
                { throwOnError: true }
            ),
    });
}

/** Anyone can replay the draw from this record, without trusting Frak. */
export function publicDrawUrl(gameId: string): string {
    const backendUrl = process.env.BACKEND_URL ?? "https://localhost:3030";
    return `${backendUrl}/common/game/${gameId}/draw`;
}

/** Not polled: a drawn draw re-reads the candidate's follow from Meta on every fetch. */
export const gameDrawQueryOptions = (gameId: string) =>
    queryOptions({
        queryKey: internalKeys.draw(gameId),
        queryFn: async () =>
            unwrap(await api().game({ gameId }).draw.get()).draw,
        staleTime: Number.POSITIVE_INFINITY,
    });

export const drawVerificationQueryOptions = (gameId: string) =>
    queryOptions({
        queryKey: internalKeys.verify(gameId),
        queryFn: async () =>
            unwrap(await api().game({ gameId }).draw.verify.get()).checks,
        staleTime: Number.POSITIVE_INFINITY,
    });

export const identityLookupQueryOptions = (query: string) =>
    queryOptions({
        queryKey: internalKeys.lookup(query),
        queryFn: async () => unwrap(await api().lookup.post({ q: query })),
        enabled: query.length > 0,
        retry: false,
    });

function useInvalidating<TInput, TOutput>(
    mutationFn: (input: TInput) => Promise<TOutput>,
    invalidate: (input: TInput) => readonly (readonly unknown[])[]
) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn,
        onSettled: (_data, _error, input) =>
            Promise.all(
                invalidate(input).map((queryKey) =>
                    queryClient.invalidateQueries({ queryKey })
                )
            ),
    });
}

export function useSeedFrakMerchant() {
    return useInvalidating(
        async (body: { domain: string; owner?: string }) =>
            unwrap(await api().game.setup.merchant.post(body)),
        () => [internalKeys.setup]
    );
}

export function usePublishSignupRule() {
    return useInvalidating(
        async (body: PublishSignupRuleInput) =>
            unwrap(await api().game.setup["signup-rule"].post(body)),
        () => [internalKeys.setup]
    );
}

export function useCreateGame() {
    return useInvalidating(
        async (body: CreateGameInput) => unwrap(await api().game.post(body)),
        () => [internalKeys.games]
    );
}

export function useSetGameStatus(gameId: string) {
    return useInvalidating(
        async (status: GameStatus) =>
            unwrap(await api().game({ gameId }).status.post({ status })),
        () => [internalKeys.games]
    );
}

export function useAnnounceGame(gameId: string) {
    return useInvalidating(
        async () => unwrap(await api().game({ gameId }).announce.post()),
        () => [internalKeys.games]
    );
}

export function useRunDraws() {
    return useInvalidating(
        async () => unwrap(await api().game["run-draws"].post()),
        () => [internalKeys.game]
    );
}

export function useFreezeDraw(gameId: string) {
    return useInvalidating(
        async () => unwrap(await api().game({ gameId }).draw.freeze.post()),
        () => [internalKeys.gameDetail(gameId), internalKeys.games]
    );
}

export function useRejectCandidate(gameId: string) {
    return useInvalidating(
        async (reason: DrawRejectionReason) =>
            unwrap(await api().game({ gameId }).draw.reject.post({ reason })),
        () => [internalKeys.gameDetail(gameId), internalKeys.games]
    );
}

export function useConfirmWinner(gameId: string) {
    return useInvalidating(
        async () => unwrap(await api().game({ gameId }).draw.confirm.post()),
        () => [internalKeys.gameDetail(gameId), internalKeys.games]
    );
}

/** Not polled: every fetch re-reads the bank on-chain. */
export const frakBankQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.bank,
        queryFn: async () => unwrap(await api().bank.get()),
        staleTime: Number.POSITIVE_INFINITY,
    });

export const cashbackRecapQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.cashback,
        queryFn: async () => unwrap(await api().cashback.get()),
    });

export function useRecheckBank() {
    return useInvalidating(
        async () => unwrap(await api().bank.recheck.post()),
        () => [internalKeys.bank]
    );
}

export const promotionsQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.promotions,
        queryFn: async () => unwrap(await api().promotions.get()).promotions,
    });

export const promotionMerchantsQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.promotionMerchants,
        queryFn: async () =>
            unwrap(await api().promotions.merchants.get()).merchants,
    });

export const sdkActivityQueryOptions = () =>
    queryOptions({
        queryKey: internalKeys.sdkActivity,
        queryFn: async () => unwrap(await api()["sdk-activity"].get()),
    });

export function useSetExplorerHidden(merchantId: string) {
    return useInvalidating(
        async (hidden: boolean) =>
            unwrap(
                await api().merchants({ merchantId }).explorer.put({ hidden })
            ),
        () => [
            internalKeys.sdkActivity,
            internalKeys.promotionMerchants,
            merchantByIdQueryKey(merchantId),
        ]
    );
}

export function useCreatePromotion() {
    return useInvalidating(
        async (body: CreatePromotionInput) =>
            unwrap(await api().promotions.post(body)),
        () => [internalKeys.promotions]
    );
}

export function useUpdatePromotion(promotionId: string) {
    return useInvalidating(
        async (body: UpdatePromotionInput) =>
            unwrap(await api().promotions({ promotionId }).patch(body)),
        () => [internalKeys.promotions]
    );
}

export function useSetPromotionEnabled(promotionId: string) {
    return useInvalidating(
        async (enabled: boolean) => {
            const promotion = api().promotions({ promotionId });
            return unwrap(
                enabled
                    ? await promotion.enable.post()
                    : await promotion.disable.post()
            );
        },
        () => [internalKeys.promotions]
    );
}

export function useGenerateSetupCode() {
    return useMutation({
        mutationFn: async (body: { domain: string; owner: string }) =>
            unwrap(await api()["setup-code"].post(body)),
    });
}
