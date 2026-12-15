import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const { fetchMerchants } = vi.hoisted(() => ({ fetchMerchants: vi.fn() }));

vi.mock("@/module/explorer/hook/useGetExplorerMerchants", () => ({
    EXPLORER_DEFAULT_PAGE: { limit: 20, offset: 0 },
    explorerMerchantsQueryOptions: () => ({
        queryKey: ["explorer", "list"],
        queryFn: fetchMerchants,
    }),
}));

import { livePromotionOf, useLivePromotion } from "./useLivePromotion";

const NOW = Date.parse("2026-12-15T12:00:00+01:00");
const promotion = (code: string, endsAt = "2027-01-01T00:00:00+01:00") => ({
    code,
    name: "Christmas 2026",
    multiplier: 2,
    recipients: ["referrer" as const],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt,
    regularReward: 18,
});

describe("livePromotionOf", () => {
    it("is null when no brand carries a promotion", () => {
        expect(livePromotionOf([{}, {}], NOW)).toBeNull();
    });

    it("picks the first brand's live promotion", () => {
        const live = livePromotionOf(
            [
                {},
                { promotion: promotion("CHRISTMAS_26") },
                { promotion: promotion("OTHER") },
            ],
            NOW
        );

        expect(live?.code).toBe("CHRISTMAS_26");
    });

    it("skips an ended promotion for a live one further down", () => {
        const live = livePromotionOf(
            [
                { promotion: promotion("OLD", "2026-12-15T11:00:00+01:00") },
                { promotion: promotion("CHRISTMAS_26") },
            ],
            NOW
        );

        expect(live?.code).toBe("CHRISTMAS_26");
    });

    it("drops a promotion whose end has passed on this device", () => {
        const ended = promotion("CHRISTMAS_26", "2026-12-15T11:00:00+01:00");

        expect(livePromotionOf([{ promotion: ended }], NOW)).toBeNull();
    });
});

describe("useLivePromotion", () => {
    const cachedWith = (merchants: object[], updatedAt: number) => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        client.setQueryData(["explorer", "list"], { merchants }, { updatedAt });
        const wrapper = ({ children }: { children: ReactNode }) =>
            createElement(QueryClientProvider, { client }, children);
        return { client, wrapper };
    };
    const restoredWith = (merchants: object[]) =>
        cachedWith(merchants, performance.timeOrigin - 60_000);

    it("trusts a list already fetched since the page loaded, with no refetch", () => {
        fetchMerchants.mockReturnValue(new Promise(() => {}));
        const { result } = renderHook(
            () => useLivePromotion({ freshOnly: true }),
            {
                wrapper: cachedWith(
                    [{ promotion: promotion("CHRISTMAS_26") }],
                    Date.now()
                ).wrapper,
            }
        );

        expect(result.current?.code).toBe("CHRISTMAS_26");
    });

    it("trusts a list restored from a previous session only once refetched", async () => {
        const live = { promotion: promotion("CHRISTMAS_26") };
        let resolve: (data: object) => void = () => {};
        fetchMerchants.mockReturnValue(
            new Promise((r) => {
                resolve = r;
            })
        );
        const { result } = renderHook(
            () => [useLivePromotion(), useLivePromotion({ freshOnly: true })],
            { wrapper: restoredWith([live]).wrapper }
        );

        expect(result.current[0]?.code).toBe("CHRISTMAS_26");
        expect(result.current[1]).toBeNull();

        resolve({ merchants: [live] });

        await waitFor(() =>
            expect(result.current[1]?.code).toBe("CHRISTMAS_26")
        );
    });

    it("keeps ignoring a restored list when the refetch fails", async () => {
        fetchMerchants.mockRejectedValue(new Error("offline"));
        const { client, wrapper } = restoredWith([
            { promotion: promotion("CHRISTMAS_26") },
        ]);
        const { result } = renderHook(
            () => useLivePromotion({ freshOnly: true }),
            { wrapper }
        );

        await waitFor(() =>
            expect(client.getQueryState(["explorer", "list"])?.status).toBe(
                "error"
            )
        );
        expect(result.current).toBeNull();
    });

    it("drops a restored promotion the refetch no longer carries", async () => {
        fetchMerchants.mockResolvedValue({ merchants: [{}] });
        const seenFresh: unknown[] = [];
        const { result } = renderHook(
            () => {
                const fresh = useLivePromotion({ freshOnly: true });
                seenFresh.push(fresh);
                return useLivePromotion();
            },
            {
                wrapper: restoredWith([
                    { promotion: promotion("CHRISTMAS_26") },
                ]).wrapper,
            }
        );

        expect(result.current?.code).toBe("CHRISTMAS_26");
        await waitFor(() => expect(result.current).toBeNull());
        expect(seenFresh.every((value) => value === null)).toBe(true);
    });
});
