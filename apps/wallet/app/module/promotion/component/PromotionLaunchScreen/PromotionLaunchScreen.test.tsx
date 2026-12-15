import { getTargetPairingClient } from "@frak-labs/wallet-shared";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { live, gameHistory, trackEvent } = vi.hoisted(() => ({
    live: { current: null as unknown },
    gameHistory: { data: undefined as unknown[] | undefined },
    trackEvent: vi.fn(),
}));

vi.mock("@frak-labs/wallet-shared", async () => {
    const { createStore } = await import("zustand/vanilla");
    const store = createStore(() => ({
        pendingSignatures: new Map<string, unknown>(),
    }));
    return { trackEvent, getTargetPairingClient: () => ({ store }) };
});
vi.mock("@/module/explorer/hook/useLivePromotion", () => ({
    useLivePromotion: () => live.current,
}));
vi.mock("@/module/game/hook/useGameHistory", () => ({
    useGameHistory: () => gameHistory,
}));

import { GameWinScreen } from "@/module/game/component/GameWinScreen";
import { gameWinStore } from "@/module/game/stores/gameWinStore";
import { promotionLaunchStore } from "@/module/promotion/stores/promotionLaunchStore";
import { modalStore } from "@/module/stores/modalStore";
import { gameResult } from "@/tests/gameFixtures";
import { PromotionLaunchScreen } from "./index";

const christmas = {
    code: "CHRISTMAS_26",
    name: "Christmas 2026",
    multiplier: 2,
    recipients: ["referrer"],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
    regularReward: 18,
};
const pairingStore = () => getTargetPairingClient().store;
const signatureRequest = {
    id: "request",
    pairingId: "pairing",
    request: "0x00" as const,
    from: "Phone",
};

describe("PromotionLaunchScreen", () => {
    beforeEach(() => {
        trackEvent.mockClear();
        live.current = christmas;
        gameHistory.data = undefined;
        promotionLaunchStore.setState({ celebrated: {} });
        gameWinStore.setState({ celebrated: {} });
        modalStore.setState({ modal: null, stack: [] });
        pairingStore().setState({ pendingSignatures: new Map() });
    });

    it("opens the launch screen once, even under a double effect", () => {
        render(
            <StrictMode>
                <PromotionLaunchScreen />
            </StrictMode>
        );

        expect(modalStore.getState().modal).toMatchObject({
            id: "promotionLaunch",
            promotion: { code: "CHRISTMAS_26" },
        });
        expect(modalStore.getState().stack).toEqual([]);
        expect(promotionLaunchStore.getState().celebrated).toEqual({
            CHRISTMAS_26: true,
        });
        const viewed = trackEvent.mock.calls.filter(
            ([name]) => name === "promotion_screen_viewed"
        );
        expect(viewed).toEqual([
            ["promotion_screen_viewed", { code: "CHRISTMAS_26" }],
        ]);
    });

    it("never opens for a promotion this device already showed", () => {
        promotionLaunchStore.setState({ celebrated: { CHRISTMAS_26: true } });

        render(<PromotionLaunchScreen />);

        expect(modalStore.getState().modal).toBeNull();
    });

    it("stays closed without a live promotion", () => {
        live.current = null;

        render(<PromotionLaunchScreen />);

        expect(modalStore.getState().modal).toBeNull();
    });

    it("waits for another modal to close instead of covering it", () => {
        modalStore.setState({ modal: { id: "transfer" }, stack: [] });
        render(<PromotionLaunchScreen />);

        expect(modalStore.getState().modal).toEqual({ id: "transfer" });
        expect(promotionLaunchStore.getState().celebrated).toEqual({});

        act(() => modalStore.getState().closeModal());

        expect(modalStore.getState().modal).toMatchObject({
            id: "promotionLaunch",
        });
    });

    it("lets a game win opened in the same render go first", () => {
        gameHistory.data = [
            gameResult({
                game: { id: "g1" },
                outcome: "won",
                confirmedAt: new Date(),
            }),
        ];
        render(
            <>
                <GameWinScreen />
                <PromotionLaunchScreen />
            </>
        );

        expect(modalStore.getState().modal).toMatchObject({ id: "gameWin" });
        expect(modalStore.getState().stack).toEqual([]);
        expect(promotionLaunchStore.getState().celebrated).toEqual({});

        act(() => modalStore.getState().closeModal());

        expect(modalStore.getState().modal).toMatchObject({
            id: "promotionLaunch",
        });
    });

    it("waits while a paired device asks for a signature", () => {
        pairingStore().setState({
            pendingSignatures: new Map([["request", signatureRequest]]),
        });
        render(<PromotionLaunchScreen />);

        expect(modalStore.getState().modal).toBeNull();

        act(() => pairingStore().setState({ pendingSignatures: new Map() }));

        expect(modalStore.getState().modal).toMatchObject({
            id: "promotionLaunch",
        });
    });
});
