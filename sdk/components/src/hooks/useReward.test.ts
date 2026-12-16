import {
    type InteractionTypeKey,
    type RewardKind,
    sdkConfigStore,
} from "@frak-labs/core-sdk";
import { getMerchantRewards } from "@frak-labs/core-sdk/actions";
import { act, renderHook, waitFor } from "@testing-library/preact";
import { h, render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReward } from "./useReward";

// Tests share `getMerchantRewards` mock state and window.FrakSetup;
// `sequence.concurrent: false` in vitest.shared.ts is what keeps them ordered.
describe("useReward", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sdkConfigStore.setCacheScope("shop.example.com");
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.documentElement.lang = "";
    });

    it("should return undefined reward initially", () => {
        const { result } = renderHook(() => useReward(false, undefined));

        expect(result.current.reward).toBeUndefined();
        expect(result.current.hasReward).toBe(false);
    });

    it("should fetch and show the reward before any client exists", async () => {
        window.FrakSetup.client = undefined;
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(result.current.reward).toContain("10");
        });
        expect(getMerchantRewards).toHaveBeenCalledOnce();
    });

    it("should wait for the SDK setup before fetching", async () => {
        const scoped = vi
            .spyOn(sdkConfigStore, "isScoped", "get")
            .mockReturnValue(false);
        window.FrakSetup.client = undefined;
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(getMerchantRewards).not.toHaveBeenCalled();

        scoped.mockReturnValue(true);
        act(() => {
            window.dispatchEvent(
                new CustomEvent("frak:config", {
                    detail: { isResolved: false, merchantId: "" },
                })
            );
        });

        await waitFor(() => {
            expect(result.current.reward).toContain("10");
        });
        expect(getMerchantRewards).toHaveBeenCalledOnce();
    });

    it("should fetch when another SDK copy already set up the client", async () => {
        vi.spyOn(sdkConfigStore, "isScoped", "get").mockReturnValue(false);
        window.FrakSetup.client = {};

        renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledOnce();
        });
    });

    it("should show a cached reward before the next frame", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);
        function Probe() {
            return h("span", null, useReward(true, undefined).reward ?? "");
        }
        const container = document.createElement("div");

        // Outside `act`, so passive effects wait for a frame; only microtasks run here.
        render(h(Probe, null), container);
        for (let i = 0; i < 10; i++) await Promise.resolve();

        expect(container.textContent).toContain("10");
        render(null, container);
    });

    it("should format the amount in the currency of the SDK config", async () => {
        window.FrakSetup.config = { metadata: { currency: "usd" } };
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(result.current.reward).toContain("11");
        });
    });

    it("should report no reward when the fetch rejects", async () => {
        vi.mocked(getMerchantRewards).mockRejectedValue(new Error("network"));

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalled();
        });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(result.current.reward).toBeUndefined();
        expect(result.current.hasReward).toBe(false);
    });

    it("should not fetch reward when shouldUseReward is false", () => {
        renderHook(() => useReward(false, undefined));

        expect(getMerchantRewards).not.toHaveBeenCalled();
    });

    it("should fetch and format a fixed reward", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(result.current.reward).toContain("10");
        });
        expect(result.current.hasReward).toBe(true);
    });

    it("should filter rewards by targetInteraction", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 15,
                        eurAmount: 15,
                        usdAmount: 16,
                        gbpAmount: 13,
                    },
                },
            },
            {
                campaignId: "c2",
                name: "Campaign 2",
                conditions: [],
                interactionTypeKey: "referral",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 5,
                        eurAmount: 5,
                        usdAmount: 6,
                        gbpAmount: 4,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, "purchase"));

        await waitFor(() => {
            expect(result.current.reward).toContain("15");
        });
    });

    it("should return undefined when no referrer rewards exist", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalled();
        });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(result.current.reward).toBeUndefined();
        expect(result.current.hasReward).toBe(false);
    });

    it("should handle undefined reward response gracefully", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                // No referrer reward — only referee
                referee: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalled();
        });

        // No referrer rewards → reward stays undefined
        expect(result.current.reward).toBeUndefined();
    });

    it("should report a percentage reward as available without a figure", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "percentage",
                    percent: 10,
                    percentOf: "purchase_amount",
                },
            },
        ]);

        const { result } = renderHook(() => useReward(true, undefined));

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalled();
        });

        await waitFor(() => {
            expect(result.current.hasReward).toBe(true);
        });
        expect(result.current.reward).toBeUndefined();
    });

    it("should format the referee reward when audience is 'referee'", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 50,
                        eurAmount: 50,
                        usdAmount: 55,
                        gbpAmount: 45,
                    },
                },
                referee: {
                    payoutType: "fixed",
                    amount: {
                        amount: 7,
                        eurAmount: 7,
                        usdAmount: 8,
                        gbpAmount: 6,
                    },
                },
            },
        ]);

        const { result } = renderHook(() =>
            useReward(true, undefined, "referee")
        );

        await waitFor(() => {
            expect(result.current.reward).toContain("7");
        });
        expect(result.current.hasReward).toBe(true);
    });

    it("should refetch when targetInteraction changes", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        type Props = { targetInteraction?: InteractionTypeKey };
        const { rerender } = renderHook(
            (props: Props) => useReward(true, props.targetInteraction),
            {
                initialProps: { targetInteraction: undefined } as Props,
            }
        );

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledTimes(1);
        });

        rerender({ targetInteraction: "purchase" });

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledTimes(2);
        });
    });

    it("should NOT refetch when re-rendered with the same `products` array reference", async () => {
        // The effect lists `products` in its dep array, so a fresh array each
        // render would hammer `getMerchantRewards`. Components guarantee a
        // stable reference by sanitizing inside a `useMemo`.
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        const stableProducts = [{ sku: "SHOE-42" }];
        const { rerender } = renderHook(() =>
            useReward(true, undefined, undefined, stableProducts)
        );

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledTimes(1);
        });

        // Same array reference — must not trigger a second fetch.
        rerender();
        rerender();

        // No `waitFor`: asserting the absence of a call, so let any errant
        // effect fire first.
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(getMerchantRewards).toHaveBeenCalledTimes(1);
    });

    it("should refetch when given a new `products` array reference with different content", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 10,
                        eurAmount: 10,
                        usdAmount: 11,
                        gbpAmount: 9,
                    },
                },
            },
        ]);

        type Props = { products?: { sku: string }[] };
        const { rerender } = renderHook(
            (props: Props) =>
                useReward(true, undefined, undefined, props.products),
            { initialProps: { products: [{ sku: "SHOE-42" }] } as Props }
        );

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledTimes(1);
        });

        rerender({ products: [{ sku: "OTHER-SKU" }] });

        await waitFor(() => {
            expect(getMerchantRewards).toHaveBeenCalledTimes(2);
        });
    });

    it("should prefer a matching-productScope campaign when a single-element products array is provided", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "rich-nonmatching",
                name: "Rich, wrong product",
                conditions: [],
                productScope: [
                    { field: "sku", operator: "eq", value: "OTHER-SKU" },
                ],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 50,
                        eurAmount: 50,
                        usdAmount: 55,
                        gbpAmount: 45,
                    },
                },
            },
            {
                campaignId: "poor-matching",
                name: "Poor, right product",
                conditions: [],
                productScope: [
                    { field: "sku", operator: "eq", value: "SHOE-42" },
                ],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 5,
                        eurAmount: 5,
                        usdAmount: 6,
                        gbpAmount: 4,
                    },
                },
            },
        ]);

        const { result } = renderHook(() =>
            useReward(true, undefined, undefined, [{ sku: "SHOE-42" }])
        );

        await waitFor(() => {
            expect(result.current.reward).toContain("5");
        });
    });

    it("should match when ANY product in a multi-product array matches the campaign's scope", async () => {
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "rich-nonmatching",
                name: "Rich, matches nothing in the basket",
                conditions: [],
                productScope: [
                    { field: "sku", operator: "eq", value: "OTHER-SKU" },
                ],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 50,
                        eurAmount: 50,
                        usdAmount: 55,
                        gbpAmount: 45,
                    },
                },
            },
            {
                campaignId: "poor-matching",
                name: "Poor, matches the second basket item",
                conditions: [],
                productScope: [
                    { field: "sku", operator: "eq", value: "SHOE-42" },
                ],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "fixed",
                    amount: {
                        amount: 5,
                        eurAmount: 5,
                        usdAmount: 6,
                        gbpAmount: 4,
                    },
                },
            },
        ]);

        // Only the second item matches the poorer campaign's scope; any-match
        // must still prefer it over the richer non-matching campaign.
        const { result } = renderHook(() =>
            useReward(true, undefined, undefined, [
                { sku: "HAT-01" },
                { sku: "SHOE-42" },
            ])
        );

        await waitFor(() => {
            expect(result.current.reward).toContain("5");
        });
    });

    it("returns the promotion boosting the reward, with the brand's own amount", async () => {
        window.FrakSetup.client = undefined;
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: fixed(20),
                promotion: {
                    code: "CHRISTMAS_26",
                    name: "Christmas 2026",
                    multiplier: 2,
                    recipients: ["referrer"],
                    startsAt: "2026-12-01T00:00:00+01:00",
                    endsAt: "2027-01-01T00:00:00+01:00",
                    regular: { referrer: fixed(10) },
                },
            },
        ]);

        const { result } = renderHook(() =>
            useReward(true, undefined, "referrer")
        );

        await waitFor(() => {
            expect(result.current.promotion).toEqual({
                promotion: expect.objectContaining({ code: "CHRISTMAS_26" }),
                amount: result.current.reward,
                regular: expect.stringContaining("10"),
                isTiered: false,
            });
        });
        expect(result.current.reward).toContain("20");
    });

    it("returns no promotion for a reward without one", async () => {
        window.FrakSetup.client = undefined;
        vi.mocked(getMerchantRewards).mockResolvedValue([
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: fixed(20),
            },
        ]);

        const { result } = renderHook(() =>
            useReward(true, undefined, "referrer")
        );

        await waitFor(() => {
            expect(result.current.reward).toContain("20");
        });
        expect(result.current.promotion).toBeUndefined();
    });

    it.each([
        ["en", "up to "],
        ["fr", "jusqu’à "],
    ] as const)(
        "words a subscription plan as a ceiling in %s",
        async (lang, prefix) => {
            document.documentElement.lang = lang;
            vi.mocked(getMerchantRewards).mockResolvedValue([
                {
                    campaignId: "sub",
                    name: "Sub",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: {
                        payoutType: "fixed",
                        amount: {
                            amount: 10,
                            eurAmount: 10,
                            usdAmount: 10,
                            gbpAmount: 10,
                        },
                    },
                    subscription: {
                        steps: [
                            {
                                from: 1,
                                to: 3,
                                referrer: {
                                    payoutType: "fixed",
                                    amount: {
                                        amount: 10,
                                        eurAmount: 10,
                                        usdAmount: 10,
                                        gbpAmount: 10,
                                    },
                                },
                            },
                        ],
                    },
                },
            ]);

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(
                    new RegExp(`^${prefix}30\\u00a0€$`)
                );
            });
        }
    );

    describe("subscription plans", () => {
        const eur = (amount: number) => ({
            amount,
            eurAmount: amount,
            usdAmount: amount,
            gbpAmount: amount,
        });
        const fixed = (amount: number) =>
            ({ payoutType: "fixed", amount: eur(amount) }) as const;
        const percent = (value: number, cap?: number) =>
            ({
                payoutType: "percentage",
                percent: value,
                percentOf: "purchase_amount",
                maxAmount: cap === undefined ? undefined : eur(cap),
            }) as const;

        function mockPlan(
            leading: ReturnType<typeof fixed> | ReturnType<typeof percent>,
            renewal: ReturnType<typeof fixed> | ReturnType<typeof percent>
        ) {
            vi.mocked(getMerchantRewards).mockResolvedValue([
                {
                    campaignId: "sub",
                    name: "Sub",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: leading,
                    subscription: {
                        steps: [
                            { from: 1, to: 1, referrer: leading },
                            { from: 2, to: 4, referrer: renewal },
                        ],
                    },
                },
            ]);
        }

        it("reports a ceiling as `upTo`", async () => {
            mockPlan(fixed(10), fixed(5));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(/^up to 25\u00a0€$/);
            });
            expect(result.current.upTo).toBe(true);
            expect(result.current.from).toBe(false);
            expect(result.current.plan).toBe(true);
        });

        it("keeps a plan out of a one-time reward and a one-shot campaign out of a subscription one", async () => {
            vi.mocked(getMerchantRewards).mockResolvedValue([
                {
                    campaignId: "one-shot",
                    name: "One shot",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: fixed(7),
                },
                {
                    campaignId: "sub",
                    name: "Sub",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: fixed(10),
                    subscription: {
                        steps: [
                            { from: 1, to: 1, referrer: fixed(10) },
                            { from: 2, to: 4, referrer: fixed(5) },
                        ],
                    },
                },
            ]);

            const oneTime = renderHook(() =>
                useReward(true, undefined, undefined, undefined, "purchase")
            );
            const subscription = renderHook(() =>
                useReward(true, undefined, undefined, undefined, "subscription")
            );

            await waitFor(() => {
                expect(oneTime.result.current.reward).toMatch(/^7\u00a0€$/);
                expect(subscription.result.current.reward).toMatch(
                    /^up to 25\u00a0€$/
                );
            });
            expect(oneTime.result.current.plan).toBe(false);
            expect(subscription.result.current.plan).toBe(true);
        });

        it("drops the plan figure when the same button turns to a kind with no reward", async () => {
            mockPlan(fixed(10), fixed(5));
            const { result, rerender } = renderHook(
                ({ kind }: { kind: RewardKind }) =>
                    useReward(true, undefined, undefined, undefined, kind),
                { initialProps: { kind: "subscription" as RewardKind } }
            );
            await waitFor(() => {
                expect(result.current.reward).toMatch(/^up to 25\u00a0€$/);
            });

            rerender({ kind: "purchase" });

            await waitFor(() => {
                expect(result.current.hasReward).toBe(false);
            });
            expect(result.current).toMatchObject({
                reward: undefined,
                upTo: false,
                plan: false,
            });
        });

        it("drops the reward when the button stops asking for one", async () => {
            mockPlan(fixed(10), fixed(5));
            const { result, rerender } = renderHook(
                ({ enabled }: { enabled: boolean }) =>
                    useReward(enabled, undefined),
                { initialProps: { enabled: true } }
            );
            await waitFor(() => {
                expect(result.current.reward).toBeDefined();
            });

            rerender({ enabled: false });

            await waitFor(() => {
                expect(result.current.reward).toBeUndefined();
            });
            expect(result.current.hasReward).toBe(false);
        });

        it("ignores an answer that arrives for inputs the button no longer has", async () => {
            let answer: (rewards: never[]) => void = () => {};
            vi.mocked(getMerchantRewards).mockReturnValueOnce(
                new Promise((resolve) => {
                    answer = resolve;
                })
            );
            const { result, rerender } = renderHook(
                ({ kind }: { kind: RewardKind }) =>
                    useReward(true, undefined, undefined, undefined, kind),
                { initialProps: { kind: "purchase" as RewardKind } }
            );
            mockPlan(fixed(10), fixed(5));
            rerender({ kind: "subscription" });
            await waitFor(() => {
                expect(result.current.reward).toMatch(/^up to 25\u00a0€$/);
            });

            await act(async () => answer([]));

            expect(result.current.reward).toMatch(/^up to 25\u00a0€$/);
            expect(result.current.hasReward).toBe(true);
        });

        it("shows the money ceiling of a plan whose first payment is a capped percentage", async () => {
            mockPlan(percent(10, 4), fixed(2));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(/^up to 10\u00a0€$/);
            });
        });

        it("shows a percentage-per-payment plan's share with the plan wording", async () => {
            mockPlan(percent(20), percent(10));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toBe("up to 20 %");
            });
            expect(result.current.hasReward).toBe(true);
            expect(result.current.upTo).toBe(true);
            expect(result.current.plan).toBe(true);
        });

        it("switches one surface from a one-shot reward to a percentage plan when its order kind changes", async () => {
            vi.mocked(getMerchantRewards).mockResolvedValue([
                {
                    campaignId: "one-shot",
                    name: "One shot",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: fixed(7),
                },
                {
                    campaignId: "sub",
                    name: "Sub",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: percent(20),
                    subscription: {
                        steps: [
                            { from: 1, to: 1, referrer: percent(20) },
                            { from: 2, to: 4, referrer: percent(10) },
                        ],
                    },
                },
            ]);

            type Props = { rewardKind: RewardKind };
            const { result, rerender } = renderHook(
                (props: Props) =>
                    useReward(
                        true,
                        undefined,
                        undefined,
                        undefined,
                        props.rewardKind
                    ),
                { initialProps: { rewardKind: "purchase" } as Props }
            );
            await waitFor(() => {
                expect(result.current.reward).toMatch(/^7\u00a0€$/);
            });
            expect(result.current.plan).toBe(false);

            rerender({ rewardKind: "subscription" });

            await waitFor(() => {
                expect(result.current.reward).toBe("up to 20 %");
            });
            expect(result.current.plan).toBe(true);
            expect(result.current.upTo).toBe(true);
        });

        it("words a mixed plan's money floor as `from`, never as a ceiling", async () => {
            mockPlan(fixed(10), percent(20));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(/^from 10\u00a0€$/);
            });
            expect(result.current.upTo).toBe(false);
            expect(result.current.from).toBe(true);
            expect(result.current.plan).toBe(true);
        });

        it("words the floor in French", async () => {
            document.documentElement.lang = "fr";
            mockPlan(fixed(10), percent(20));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(
                    /^à partir de 10\u00a0€$/
                );
            });
        });

        it("shows the floor of a percentage-led plan that renews in money", async () => {
            mockPlan(percent(10), fixed(3));

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(/^from 9\u00a0€$/);
            });
        });

        it("reports no plan for a one-shot reward", async () => {
            vi.mocked(getMerchantRewards).mockResolvedValue([
                {
                    campaignId: "one-shot",
                    name: "One shot",
                    conditions: [],
                    interactionTypeKey: "purchase",
                    referrer: fixed(8),
                },
            ]);

            const { result } = renderHook(() => useReward(true, undefined));

            await waitFor(() => {
                expect(result.current.reward).toMatch(/^8\u00a0€$/);
            });
            expect(result.current.plan).toBe(false);
            expect(result.current.from).toBe(false);
        });
    });

    describe("when the inputs change", () => {
        const promoted = [
            {
                campaignId: "c1",
                name: "Campaign 1",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: fixed(36),
                promotion: {
                    code: "CHRISTMAS_26",
                    name: "Christmas 2026",
                    multiplier: 2,
                    recipients: ["referrer" as const],
                    startsAt: "2026-12-01T00:00:00+01:00",
                    endsAt: "2027-01-01T00:00:00+01:00",
                    regular: { referrer: fixed(18) },
                },
            },
        ];
        const percentage = [
            {
                campaignId: "c2",
                name: "Campaign 2",
                conditions: [],
                interactionTypeKey: "purchase",
                referrer: {
                    payoutType: "percentage" as const,
                    percent: 10,
                    percentOf: "purchase_amount" as const,
                },
            },
        ];
        type Props = { targetInteraction?: InteractionTypeKey };

        async function promotedThenRerendered() {
            const hook = renderHook(
                (props: Props) =>
                    useReward(true, props.targetInteraction, "referrer"),
                { initialProps: { targetInteraction: undefined } as Props }
            );
            await waitFor(() => {
                expect(hook.result.current.promotion).toBeDefined();
            });
            hook.rerender({ targetInteraction: "purchase" });
            return hook;
        }

        it("drops the old amount and promotion when the new best reward is a percentage", async () => {
            vi.mocked(getMerchantRewards)
                .mockResolvedValueOnce(promoted)
                .mockResolvedValueOnce(percentage);

            const { result } = await promotedThenRerendered();

            await waitFor(() => {
                expect(result.current.reward).toBeUndefined();
            });
            expect(result.current.promotion).toBeUndefined();
            expect(result.current.hasReward).toBe(true);
        });

        it("drops the old amount and promotion when no reward matches any more", async () => {
            vi.mocked(getMerchantRewards)
                .mockResolvedValueOnce(promoted)
                .mockResolvedValueOnce([]);

            const { result } = await promotedThenRerendered();

            await waitFor(() => {
                expect(result.current.hasReward).toBe(false);
            });
            expect(result.current.reward).toBeUndefined();
            expect(result.current.promotion).toBeUndefined();
        });

        it("ignores a response for inputs that have since changed", async () => {
            let resolveFirst: (rewards: typeof promoted) => void = () => {};
            vi.mocked(getMerchantRewards)
                .mockReturnValueOnce(
                    new Promise((resolve) => {
                        resolveFirst = resolve;
                    })
                )
                .mockResolvedValueOnce([
                    {
                        ...promoted[0],
                        referrer: fixed(5),
                        promotion: undefined,
                    },
                ]);

            const { result, rerender } = renderHook(
                (props: Props) =>
                    useReward(true, props.targetInteraction, "referrer"),
                { initialProps: { targetInteraction: undefined } as Props }
            );
            rerender({ targetInteraction: "purchase" });
            await waitFor(() => {
                expect(result.current.reward).toContain("5");
            });

            await act(async () => {
                resolveFirst(promoted);
            });

            expect(result.current.reward).toContain("5");
            expect(result.current.promotion).toBeUndefined();
        });
    });
});

function fixed(eur: number) {
    return {
        payoutType: "fixed" as const,
        amount: {
            amount: eur,
            eurAmount: eur,
            usdAmount: eur,
            gbpAmount: eur,
        },
    };
}
