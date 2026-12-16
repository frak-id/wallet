import type { BestReward } from "@frak-labs/core-sdk/rewards";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { trackEvent } from "../../common/analytics";
import {
    type SharingOutcomes,
    type SharingPageControllerInput,
    type SharingResolvedShareData,
    useSharingPageController,
} from "./useSharingPageController";

vi.mock("../../common/analytics", () => ({
    trackEvent: vi.fn(),
}));

const copy = vi.fn();
vi.mock("../../common/hook/useCopyToClipboardWithState", () => ({
    useCopyToClipboardWithState: () => ({ copy }),
}));

let lastRewardQuery: { products?: unknown } | undefined;
type RewardHookResult = {
    data?: Partial<BestReward>;
    isPending?: boolean;
    isError?: boolean;
};
// Settled-empty by default; the reward-view tests select each arm explicitly.
let rewardHookReturn: (args: { products?: unknown }) => RewardHookResult =
    () => ({
        data: undefined,
        isPending: false,
        isError: false,
    });
vi.mock("../../common/hook/useFormattedEstimatedReward", () => ({
    useFormattedEstimatedReward: (args: { products?: unknown }) => {
        lastRewardQuery = args;
        return rewardHookReturn(args);
    },
}));

const triggerSharing = vi.fn();
let lastShareLinkArgs: unknown[] = [];
vi.mock("./useShareLink", () => ({
    useShareLink: (...args: unknown[]) => {
        lastShareLinkArgs = args;
        return {
            mutate: triggerSharing,
            isPending: false,
            canShare: false,
        };
    },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

// real UUIDs: `FrakContextManager` validates these, and a short stand-in makes
// `buildSharingLink` return null
const merchantId = "550e8400-e29b-41d4-a716-446655440000";
const clientId = "550e8400-e29b-41d4-a716-446655440001";

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

function setup(
    outcomes: Partial<SharingOutcomes> = {},
    input: Partial<SharingPageControllerInput> = {}
) {
    const dismiss = vi.fn();
    const install = vi.fn();
    const result = renderHook(
        () =>
            useSharingPageController({
                merchantId,
                clientId,
                link: "https://acme.example/kettle",
                merchant: { name: "Acme" },
                source: "sharing_page_wallet",
                installUrl: null,
                chrome: { mode: "full" },
                t: (key) => key,
                locale: "fr",
                ...input,
                outcomes: { dismiss, install, ...outcomes },
            }),
        { wrapper }
    );
    return { ...result, dismiss, install };
}

beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    rewardHookReturn = () => ({
        data: undefined,
        isPending: false,
        isError: false,
    });
});

/** The `estimatedReward` interpolation the controller injected into the last `t` call. */
function lastEstimatedReward(rawT: ReturnType<typeof vi.fn>) {
    return rawT.mock.calls.at(-1)?.[1]?.estimatedReward;
}

/** The `estimatedRewardPhrase` interpolation the controller injected into the last `t` call. */
function lastEstimatedRewardPhrase(rawT: ReturnType<typeof vi.fn>) {
    return rawT.mock.calls.at(-1)?.[1]?.estimatedRewardPhrase;
}

describe("view tracking", () => {
    it("reports the SDK entry point on sharing_page_viewed", () => {
        setup({}, { entryPoint: "ambassador" });

        expect(trackEvent).toHaveBeenCalledWith(
            "sharing_page_viewed",
            expect.objectContaining({
                merchant_id: merchantId,
                entry_point: "ambassador",
            })
        );
    });
});

describe("outcome hand-off", () => {
    it("does not share locally when the host takes the share", () => {
        const share = vi.fn(() => true);
        const { result } = setup({ share });

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalled();
        expect(triggerSharing).not.toHaveBeenCalled();
    });

    it("shares locally when the host declines it", () => {
        const share = vi.fn(() => false);
        const { result } = setup({ share });

        act(() => result.current.actions.onShare());

        expect(triggerSharing).toHaveBeenCalled();
    });

    it("reports the tap when the host takes the share", () => {
        // `useShareLink` never runs on this path, so without this the whole
        // handed-off share funnel is invisible in PostHog.
        const { result } = setup({ share: () => true });

        act(() => result.current.actions.onShare());

        expect(trackEvent).toHaveBeenCalledWith("sharing_link_started", {
            source: "sharing_page_wallet",
            merchant_id: merchantId,
            handed_off: true,
            native: false,
        });
    });

    it("marks a share native when a host drew the chrome", () => {
        const { result } = setup(
            { share: () => true },
            { chrome: { mode: "none" } }
        );

        act(() => result.current.actions.onShare());

        expect(trackEvent).toHaveBeenCalledWith(
            "sharing_link_started",
            expect.objectContaining({
                source: "sharing_page_wallet",
                native: true,
            })
        );
    });

    it("reports a handed-off share even with no link of its own", () => {
        const { result } = setup(
            { share: () => true },
            { clientId: undefined }
        );

        act(() => result.current.actions.onShare());

        expect(result.current.sharingLink).toBeNull();
        expect(trackEvent).toHaveBeenCalledWith(
            "sharing_link_started",
            expect.objectContaining({ handed_off: true })
        );
    });

    it("records the interaction when the host takes the share", () => {
        const recordSharing = vi.fn();
        const { result } = setup({ share: () => true, recordSharing });

        act(() => result.current.actions.onShare());

        expect(recordSharing).toHaveBeenCalled();
    });

    it("leaves the local share to `useShareLink` to report", () => {
        // The local path emits `sharing_link_started` from inside the mutation,
        // which is mocked here — the controller must not double-fire it.
        const { result } = setup({ share: () => false });

        act(() => result.current.actions.onShare());

        expect(trackEvent).not.toHaveBeenCalledWith(
            "sharing_link_started",
            expect.anything()
        );
    });

    it("writes the clipboard before offering the copy to a host", () => {
        // `outcomes.copy` reports that a return scheme was present, not that a
        // host answered it, so skipping the local write on its say-so toasts
        // over an untouched clipboard in an ordinary browser. Both writes
        // carry a link, and a host's lands after this one.
        const order: string[] = [];
        const copyOutcome = vi.fn(() => {
            order.push("handoff");
            return true;
        });
        vi.mocked(copy).mockImplementation(() => {
            order.push("write");
        });
        const { result } = setup({ copy: copyOutcome });

        act(() => result.current.actions.onCopy());

        expect(copyOutcome).toHaveBeenCalled();
        expect(copy).toHaveBeenCalled();
        expect(order).toEqual(["write", "handoff"]);
    });

    it("still shows the confirmation after a handed-off copy", () => {
        const { result } = setup({ copy: () => true });

        act(() => result.current.actions.onCopy());

        expect(result.current.view).toBe("confirmation");
    });

    it("writes the clipboard when there is no host", () => {
        const { result } = setup();

        act(() => result.current.actions.onCopy());

        expect(copy).toHaveBeenCalledWith(
            expect.stringContaining("acme.example")
        );
    });
});

describe("confirmation lifecycle", () => {
    it("opens on the share screen by default", () => {
        expect(setup().result.current.view).toBe("share");
    });

    it("opens on the confirmation screen when the host says so", () => {
        const { result } = setup({}, { confirmed: true });
        expect(result.current.view).toBe("confirmation");
    });

    it("honours a `confirmed` that arrives after mount", () => {
        const { result, rerender } = renderHook(
            ({ confirmed }: { confirmed: boolean }) =>
                useSharingPageController({
                    merchantId,
                    clientId,
                    link: "https://acme.example/kettle",
                    merchant: { name: "Acme" },
                    source: "sharing_page_wallet",
                    installUrl: null,
                    chrome: { mode: "full" },
                    confirmed,
                    t: (key) => key,
                    locale: "fr",
                    outcomes: { dismiss: vi.fn(), install: vi.fn() },
                }),
            { wrapper, initialProps: { confirmed: false } }
        );

        expect(result.current.view).toBe("share");
        rerender({ confirmed: true });
        expect(result.current.view).toBe("confirmation");
    });

    it("returns to the share screen on share-again", () => {
        const shareAgain = vi.fn();
        const { result } = setup({ shareAgain }, { confirmed: true });

        act(() => result.current.actions.onShareAgain());

        expect(result.current.view).toBe("share");
        expect(shareAgain).toHaveBeenCalled();
    });

    it("restores a confirmation for the share it was saved under", () => {
        const products = [{ productId: "sku-1", title: "Kettle" }];
        const first = setup({ copy: () => true }, { products });
        act(() => first.result.current.actions.onCopy());
        expect(first.result.current.view).toBe("confirmation");

        // A pooled web view survives the sheet, so the next one re-reads this.
        expect(setup({}, { products }).result.current.view).toBe(
            "confirmation"
        );
    });

    it("does not carry a confirmation over to a different share", () => {
        const first = setup(
            { copy: () => true },
            { products: [{ productId: "sku-1", title: "Kettle" }] }
        );
        act(() => first.result.current.actions.onCopy());
        expect(first.result.current.view).toBe("confirmation");

        // Same merchant, same sharer, different product: a share the user has
        // not made yet, so the success screen is not theirs to see.
        const second = setup(
            {},
            { products: [{ productId: "sku-2", title: "Teapot" }] }
        );
        expect(second.result.current.view).toBe("share");
    });

    it("re-reads once the client id is minted", () => {
        // `clientId` resolves asynchronously, so the scope the page first
        // renders with is not the one the share was saved under.
        const first = setup({ copy: () => true });
        act(() => first.result.current.actions.onCopy());

        const { result, rerender } = renderHook(
            ({ id }: { id?: string }) =>
                useSharingPageController({
                    merchantId,
                    clientId: id,
                    link: "https://acme.example/kettle",
                    merchant: { name: "Acme" },
                    source: "sharing_page_wallet",
                    installUrl: null,
                    chrome: { mode: "full" },
                    t: (key) => key,
                    locale: "fr",
                    outcomes: { dismiss: vi.fn(), install: vi.fn() },
                }),
            { wrapper, initialProps: { id: undefined as string | undefined } }
        );

        expect(result.current.view).toBe("share");
        rerender({ id: clientId });
        expect(result.current.view).toBe("confirmation");
    });

    it("keeps a confirmation earned before the client id landed", () => {
        // `buildSharingLink` takes a session wallet with no `clientId`, so the
        // confirmation is reachable inside that window and the scope moves
        // underneath it.
        const { result, rerender } = renderHook(
            ({ id }: { id?: string }) =>
                useSharingPageController({
                    merchantId,
                    clientId: id,
                    wallet: "0x0000000000000000000000000000000000000001",
                    link: "https://acme.example/kettle",
                    merchant: { name: "Acme" },
                    source: "sharing_page_wallet",
                    installUrl: null,
                    chrome: { mode: "full" },
                    t: (key) => key,
                    locale: "fr",
                    outcomes: {
                        dismiss: vi.fn(),
                        install: vi.fn(),
                        copy: () => true,
                    },
                }),
            { wrapper, initialProps: { id: undefined as string | undefined } }
        );

        act(() => result.current.actions.onCopy());
        expect(result.current.view).toBe("confirmation");

        rerender({ id: clientId });
        expect(result.current.view).toBe("confirmation");
    });

    it("reports the completed action to the host", () => {
        const onConfirmed = vi.fn();
        const { result } = setup({ onConfirmed, copy: () => false });

        act(() => result.current.actions.onCopy());

        expect(onConfirmed).toHaveBeenCalledWith("copied");
    });

    it("records the sharing interaction on a copy, not only on a share", () => {
        const recordSharing = vi.fn();
        const { result } = setup({ recordSharing });

        act(() => result.current.actions.onCopy());

        expect(recordSharing).toHaveBeenCalled();
    });

    it("falls back to the plain dismiss when there is no confirmation dismiss", () => {
        const { result, dismiss } = setup();

        act(() => result.current.actions.onConfirmationDismiss());

        expect(dismiss).toHaveBeenCalled();
    });
});

describe("reward view", () => {
    it("reports still-resolving when the query is in flight with no seed", () => {
        rewardHookReturn = () => ({
            data: undefined,
            isPending: true,
            isError: false,
        });

        const { result } = setup();

        expect(result.current.reward).toEqual({ status: "loading" });
    });

    it("uses the seed and skips the skeleton while the query is in flight", () => {
        rewardHookReturn = () => ({
            data: undefined,
            isPending: true,
            isError: false,
        });
        const rawT = vi.fn((key: string) => key);

        const { result } = setup({}, { seedReward: "10 EUR", t: rawT });

        expect(result.current.reward).toEqual({
            status: "ready",
            provisional: true,
        });
        expect(lastEstimatedReward(rawT)).toBe("10 EUR");
    });

    it("keeps the seed as a plain ready state once the fetch has failed", () => {
        rewardHookReturn = () => ({
            data: undefined,
            isPending: false,
            isError: true,
        });
        const rawT = vi.fn((key: string) => key);

        const { result } = setup({}, { seedReward: "10 EUR", t: rawT });

        expect(result.current.reward).toEqual({ status: "ready" });
        expect(lastEstimatedReward(rawT)).toBe("10 EUR");
    });

    it("never words a seed as a ceiling", () => {
        rewardHookReturn = () => ({
            data: { formatted: "30 EUR", upTo: true },
            isPending: true,
            isError: false,
        });
        const rawT = vi.fn((key: string) => key);

        setup({}, { seedReward: "10 EUR", t: rawT });

        expect(lastEstimatedRewardPhrase(rawT)).toBe("10 EUR");
    });

    it("reports reward-free once the query settles empty, dropping the seed", () => {
        rewardHookReturn = () => ({
            data: undefined,
            isPending: false,
            isError: false,
        });
        const rawT = vi.fn((key: string) => key);

        const { result } = setup({}, { seedReward: "10 EUR", t: rawT });

        expect(result.current.reward).toEqual({ status: "empty" });
        expect(lastEstimatedReward(rawT)).toBe("");
    });

    it("keeps a settled reward through a failed background refetch", () => {
        // TanStack Query keeps stale `data` when a background refetch fails, so
        // `isError` alone must not blank an already-rendered reward.
        rewardHookReturn = () => ({
            data: { formatted: "10 EUR" },
            isPending: false,
            isError: true,
        });
        const rawT = vi.fn((key: string) => key);

        const { result } = setup({}, { t: rawT });

        expect(result.current.reward.status).toBe("ready");
        expect(lastEstimatedReward(rawT)).toBe("10 EUR");
    });

    it("reports still-resolving, not reward-free, when the query rejects", () => {
        rewardHookReturn = () => ({
            data: undefined,
            isPending: false,
            isError: true,
        });

        const { result } = setup();

        expect(result.current.reward).toEqual({ status: "loading" });
    });

    it("selects the ready arm with the settled query's full reward breakdown", () => {
        // Referrer and referee are the same type, so a swap would still compile.
        const data: Partial<BestReward> = {
            formatted: "10 %",
            payoutType: "percentage",
            minPurchaseAmount: "50 EUR",
            isProductScoped: true,
            lockupDurationDays: 7,
            referrerReward: {
                payoutType: "percentage",
                percent: 10,
                percentOf: "purchase_amount",
            },
            refereeReward: {
                payoutType: "percentage",
                percent: 5,
                percentOf: "purchase_amount",
            },
            minPurchaseValue: 50,
            parts: { integer: "10", unit: "%", unitPosition: "suffix" },
        };
        rewardHookReturn = () => ({ data, isPending: false, isError: false });

        const { result } = setup();

        expect(result.current.reward).toEqual({
            status: "ready",
            payoutType: "percentage",
            minPurchaseAmount: "50 EUR",
            isProductScoped: true,
            lockupDurationDays: 7,
            breakdown: {
                referrer: data.referrerReward,
                referee: data.refereeReward,
                minPurchaseValue: 50,
            },
            parts: data.parts,
        });
    });

    it("passes a plan's ceiling flag, plan and phrase through to the ready arm", () => {
        const subscription = {
            stepBy: "cycle" as const,
            steps: [{ from: 1, to: 3 }],
        };
        rewardHookReturn = () => ({
            data: { formatted: "30 EUR", upTo: true, subscription },
            isPending: false,
            isError: false,
        });
        const rawT = vi.fn((key: string, options?: { reward?: string }) =>
            key === "sdk.sharingPage.card.upToAmount"
                ? `up to ${options?.reward}`
                : key
        );

        const { result } = setup({}, { t: rawT });

        expect(result.current.reward).toMatchObject({
            status: "ready",
            upTo: true,
            breakdown: { plan: subscription },
        });
        expect(result.current.reward).not.toHaveProperty("provisional");
        expect(lastEstimatedReward(rawT)).toBe("30 EUR");
        expect(lastEstimatedRewardPhrase(rawT)).toBe("up to 30 EUR");
    });

    it("words a percent-only plan as a share of each payment", () => {
        const subscription = {
            stepBy: "cycle" as const,
            steps: [{ from: 1, to: 3 }],
        };
        rewardHookReturn = () => ({
            data: {
                formatted: "20 %",
                upTo: true,
                subscription,
                parts: { integer: "20", unit: "%", unitPosition: "suffix" },
            },
            isPending: false,
            isError: false,
        });
        const rawT = vi.fn((key: string, options?: { reward?: string }) =>
            key === "sdk.sharingPage.card.upToPercentAmount"
                ? `up to ${options?.reward} of each payment`
                : key
        );

        setup({}, { t: rawT });

        expect(lastEstimatedRewardPhrase(rawT)).toBe(
            "up to 20 % of each payment"
        );
    });

    it("words a plan floor as from, and reads a written up to as from too", () => {
        const subscription = {
            stepBy: "cycle" as const,
            steps: [{ from: 1, to: 3 }],
        };
        rewardHookReturn = () => ({
            data: { formatted: "10 EUR", from: true, subscription },
            isPending: false,
            isError: false,
        });
        const rawT = vi.fn((key: string, options?: Record<string, unknown>) => {
            if (key === "sdk.sharingPage.card.fromAmount") {
                return `from ${options?.reward}`;
            }
            return key === "sharing.text"
                ? `Earn up to ${options?.estimatedReward}`
                : key;
        });
        const share = vi.fn(() => true);

        const { result } = setup({ share }, { t: rawT });
        act(() => result.current.actions.onShare());

        expect(result.current.reward).toMatchObject({
            status: "ready",
            from: true,
            breakdown: { plan: subscription },
        });
        expect(lastEstimatedRewardPhrase(rawT)).toBe("from 10 EUR");
        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({ text: "Earn from 10 EUR" })
        );
    });

    it("hands the merchant currency to the plan breakdown", () => {
        rewardHookReturn = () => ({
            data: { formatted: "$30" },
            isPending: false,
            isError: false,
        });

        const { result } = setup({}, { rewardQuery: { currency: "usd" } });

        expect(result.current.reward).toMatchObject({
            breakdown: { currency: "usd" },
        });
    });

    it("leaves a one-off reward's phrase as the bare figure", () => {
        rewardHookReturn = () => ({
            data: { formatted: "10 EUR" },
            isPending: false,
            isError: false,
        });
        const rawT = vi.fn((key: string) => key);

        setup({}, { t: rawT });

        expect(lastEstimatedRewardPhrase(rawT)).toBe("10 EUR");
    });

    it("reports reward-free in the same render when the selection changes to a product with no reward", () => {
        rewardHookReturn = (args) => {
            const products = args.products as { title?: string }[] | undefined;
            const scopedToB = products?.some(
                (product) => product.title === "Product B"
            );
            return scopedToB
                ? { data: undefined, isPending: false, isError: false }
                : {
                      data: { formatted: "10 EUR" },
                      isPending: false,
                      isError: false,
                  };
        };

        const { result } = setup(
            {},
            {
                products: [
                    { title: "Product A", link: "https://acme.example/a" },
                    { title: "Product B", link: "https://acme.example/b" },
                ],
            }
        );

        expect(result.current.reward.status).toBe("ready");

        act(() => result.current.products?.onSelect(1));

        expect(result.current.reward).toEqual({ status: "empty" });
    });

    const christmas = {
        code: "CHRISTMAS_26",
        name: "Christmas 2026",
        multiplier: 2,
        recipients: ["referrer" as const],
        startsAt: "2026-12-01T00:00:00+01:00",
        endsAt: "2026-12-31T23:59:59+01:00",
        regular: {},
    };

    it("carries a promotion with its regular amount and Paris end day", () => {
        rewardHookReturn = () => ({
            data: {
                formatted: "36 €",
                promotion: christmas,
                regularFormatted: "18 €",
            },
            isPending: false,
            isError: false,
        });

        const { result } = setup();

        expect(result.current.reward).toMatchObject({
            status: "ready",
            promotion: {
                code: "CHRISTMAS_26",
                multiplier: 2,
                formattedEnd: "31 décembre",
                amount: "36 €",
                regular: "18 €",
            },
        });
    });

    it("drops a promotion that has no regular amount to show", () => {
        rewardHookReturn = () => ({
            data: { formatted: "36 €", promotion: christmas },
            isPending: false,
            isError: false,
        });

        const { result } = setup();

        expect(result.current.reward).toMatchObject({ status: "ready" });
        expect(
            result.current.reward.status === "ready" &&
                result.current.reward.promotion
        ).toBeUndefined();
    });
});

describe("props it derives", () => {
    it("hides the product picker when there are no products", () => {
        expect(setup().result.current.products).toBeUndefined();
    });

    it("exposes the picker and tracks the selection", () => {
        const { result } = setup(
            {},
            {
                products: [
                    { title: "Kettle", link: "https://acme.example/k" },
                    { title: "Mug", link: "https://acme.example/m" },
                ],
            }
        );

        expect(result.current.products?.selectedIndex).toBe(0);
        act(() => result.current.products?.onSelect(1));
        expect(result.current.products?.selectedIndex).toBe(1);
        expect(result.current.sharingLink).toContain("acme.example/m");
    });

    it("skips a title-less entry when picking the default selection", () => {
        const { result } = setup(
            {},
            {
                products: [
                    { sku: "HIDDEN-1", link: "https://acme.example/hidden" },
                    {
                        title: "Socks",
                        sku: "SOCK-9",
                        link: "https://acme.example/s",
                    },
                ],
            }
        );

        expect(result.current.products?.selectedIndex).toBe(1);
        expect(lastRewardQuery?.products).toEqual([
            { title: "Socks", sku: "SOCK-9", link: "https://acme.example/s" },
        ]);
        expect(result.current.sharingLink).toContain("acme.example/s");
    });

    it("scopes the reward to every entry when none is renderable", () => {
        const products = [
            { sku: "HIDDEN-1", link: "https://acme.example/hidden" },
            { sku: "HIDDEN-2" },
        ];
        const { result } = setup({}, { products });

        expect(result.current.products?.selectedIndex).toBeUndefined();
        expect(lastRewardQuery?.products).toEqual(products);
        expect(result.current.sharingLink).toContain("acme.example/kettle");
    });

    it("lets a host hand off a share the platform cannot do itself", () => {
        // `useShareLink` is mocked to `canShare: false`, as in an Android WebView
        expect(setup().result.current.share.canShare).toBe(false);
        expect(
            setup({}, { canHandOff: true }).result.current.share.canShare
        ).toBe(true);
    });

    it("can act while it has a link of its own", () => {
        expect(setup().result.current.share.canAct).toBe(true);
    });

    it("cannot act with neither a link nor a host", () => {
        // No clientId and no wallet: `buildSharingLink` returns null.
        const { result } = setup({}, { clientId: undefined });

        expect(result.current.sharingLink).toBeNull();
        expect(result.current.share.canAct).toBe(false);
    });

    it("can act with no link of its own once a host is listening", () => {
        // The host services share/copy with the link IT built; this page having
        // none must not disable CTAs the host can fulfil.
        const { result } = setup({}, { clientId: undefined, canHandOff: true });

        expect(result.current.sharingLink).toBeNull();
        expect(result.current.share.canAct).toBe(true);
    });
});

describe("the copied event", () => {
    it("reports the link when this page wrote the clipboard", () => {
        const { result } = setup({ copy: () => false });

        act(() => result.current.actions.onCopy());

        expect(trackEvent).toHaveBeenCalledWith(
            "sharing_link_copied",
            expect.objectContaining({
                link: expect.stringContaining("acme.example"),
                handed_off: false,
            })
        );
    });

    it("reports the link it wrote, even when a host was offered it", () => {
        // `handed_off` only means a return scheme was present; it is not proof
        // a host answered. The link this page wrote is observable, so it is
        // reported either way.
        const { result } = setup({ copy: () => true });

        act(() => result.current.actions.onCopy());

        expect(trackEvent).toHaveBeenCalledWith(
            "sharing_link_copied",
            expect.objectContaining({
                link: expect.stringContaining("acme.example"),
                handed_off: true,
            })
        );
    });

    it("completes a handed-off copy even with no link of its own", () => {
        const recordSharing = vi.fn();
        const onConfirmed = vi.fn();
        const { result } = setup(
            { copy: () => true, recordSharing, onConfirmed },
            { clientId: undefined }
        );

        act(() => result.current.actions.onCopy());

        expect(result.current.sharingLink).toBeNull();
        expect(copy).not.toHaveBeenCalled();
        expect(recordSharing).toHaveBeenCalled();
        expect(onConfirmed).toHaveBeenCalledWith("copied");
        expect(result.current.view).toBe("confirmation");
    });

    it("does nothing with neither a link nor a host", () => {
        const recordSharing = vi.fn();
        const { result } = setup({ recordSharing }, { clientId: undefined });

        act(() => result.current.actions.onCopy());

        expect(copy).not.toHaveBeenCalled();
        expect(trackEvent).not.toHaveBeenCalledWith(
            "sharing_link_copied",
            expect.anything()
        );
        expect(recordSharing).not.toHaveBeenCalled();
        expect(result.current.view).toBe("share");
    });
});

describe("share payload precedence", () => {
    it("keeps today's copy byte-for-byte with no products and no overrides", () => {
        const share = vi.fn(() => true);
        const { result } = setup({ share });

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({
                title: "sharing.title",
                text: "sharing.text",
            })
        );
    });

    it("prefers the per-call override over everything else", () => {
        const share = vi.fn(() => true);
        const { result } = setup(
            { share },
            {
                shareTitle: "Custom title",
                shareText: "Custom text",
                shareImage: "https://cdn.example.com/custom.png",
                products: [
                    {
                        title: "Kettle",
                        link: "https://acme.example/k",
                        imageUrl: "https://cdn.example.com/kettle.png",
                    },
                ],
            }
        );

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({
                title: "Custom title",
                text: "Custom text",
                imageUrl: "https://cdn.example.com/custom.png",
            })
        );
    });

    it("falls to the selected product when there is no per-call override", () => {
        const share = vi.fn(() => true);
        const { result } = setup(
            { share },
            {
                products: [
                    {
                        title: "Kettle",
                        link: "https://acme.example/k",
                        imageUrl: "https://cdn.example.com/kettle.png",
                    },
                ],
            }
        );

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({
                title: "Kettle",
                imageUrl: "https://cdn.example.com/kettle.png",
            })
        );
    });

    it("falls to the merchant logo when neither an override nor a product supplies an image", () => {
        const share = vi.fn(() => true);
        const { result } = setup(
            { share },
            {
                merchant: {
                    name: "Acme",
                    logoUrl: "https://cdn.example.com/logo.png",
                },
            }
        );

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({
                imageUrl: "https://cdn.example.com/logo.png",
            })
        );
    });

    it("treats an empty-string override as no override, not a blank value", () => {
        const share = vi.fn(() => true);
        const { result } = setup(
            { share },
            {
                shareTitle: "",
                products: [{ title: "Kettle", link: "https://acme.example/k" }],
            }
        );

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({ title: "Kettle" })
        );
    });

    it("passes the same precedence into the local useShareLink path", () => {
        setup({}, { shareTitle: "Custom title", shareText: "Custom text" });

        const [, shareData] = lastShareLinkArgs as [
            unknown,
            { title: string; text: string },
        ];
        expect(shareData.title).toBe("Custom title");
        expect(shareData.text).toBe("Custom text");
    });
});

describe("share payload sanitization", () => {
    it("strips bidi overrides and control characters from a product title", () => {
        const share = vi.fn(() => true);
        const { result } = setup(
            { share },
            {
                products: [
                    {
                        title: "Kett\u202Ele\u0007r",
                        link: "https://acme.example/k",
                    },
                ],
            }
        );

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({ title: "Kettler" })
        );
    });

    it("clips an over-budget product title to the wire budget", () => {
        const share = vi.fn((_data: SharingResolvedShareData) => true);
        const { result } = setup(
            { share },
            {
                products: [
                    { title: "a".repeat(300), link: "https://acme.example/k" },
                ],
            }
        );

        act(() => result.current.actions.onShare());

        const { title } = share.mock.calls[0][0];
        expect(title.length).toBe(120);
        expect(title.endsWith("…")).toBe(true);
    });

    it("flattens a blank line in a title to a single space", () => {
        const share = vi.fn(() => true);
        const { result } = setup({ share }, { shareTitle: "A\n\n\nB" });

        act(() => result.current.actions.onShare());

        expect(share).toHaveBeenCalledWith(
            expect.objectContaining({ title: "A B" })
        );
    });

    it("drops a product image that is not a safe https URL", () => {
        const share = vi.fn(() => true);
        for (const imageUrl of [
            "http://cdn.example.com/x.png",
            "javascript:alert(1)",
            "https://192.168.1.1/x.png",
        ]) {
            share.mockClear();
            const { result } = setup(
                { share },
                {
                    products: [
                        {
                            title: "Kettle",
                            link: "https://acme.example/k",
                            imageUrl,
                        },
                    ],
                }
            );

            act(() => result.current.actions.onShare());

            expect(share).toHaveBeenCalledWith(
                expect.objectContaining({ imageUrl: undefined })
            );
        }
    });
});
