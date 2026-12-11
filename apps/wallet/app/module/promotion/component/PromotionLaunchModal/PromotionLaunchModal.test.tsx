import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { navigate, trackEvent, confetti } = vi.hoisted(() => ({
    navigate: vi.fn(),
    trackEvent: vi.fn(),
    confetti: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, values?: object) =>
            values ? `${key}:${JSON.stringify(values)}` : key,
        i18n: { language: "fr" },
    }),
}));
vi.mock("@frak-labs/wallet-shared", () => ({ trackEvent }));
vi.mock("@/module/common/hook/useConfettiBurst", () => ({
    useConfettiBurst: confetti,
}));

import { modalStore } from "@/module/stores/modalStore";
import { PromotionLaunchModal } from "./index";

const promotionOf = (multiplier: number) => ({
    code: "CHRISTMAS_26",
    name: "Christmas 2026",
    multiplier,
    recipients: ["referrer" as const],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
    regularReward: 18,
});

describe("PromotionLaunchModal", () => {
    beforeEach(() => {
        navigate.mockClear();
        trackEvent.mockClear();
        confetti.mockClear();
        modalStore.setState({
            modal: { id: "promotionLaunch", promotion: promotionOf(2) },
            stack: [],
        });
    });

    it("celebrates a doubling with confetti", () => {
        render(
            <PromotionLaunchModal
                promotion={promotionOf(2)}
                onClose={vi.fn()}
            />
        );

        expect(screen.getByText("×2")).toBeInTheDocument();
        expect(
            screen.getByText("explorer.promotion.christmasTitle")
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                'wallet.promotion.launch.description:{"context":"doubled","multiplier":"2","date":"31 décembre"}'
            )
        ).toBeInTheDocument();
        expect(confetti).toHaveBeenCalled();
    });

    it("names another multiplier in the user's language", () => {
        render(
            <PromotionLaunchModal
                promotion={promotionOf(1.5)}
                onClose={vi.fn()}
            />
        );

        expect(screen.getByText("×1,5")).toBeInTheDocument();
        expect(
            screen.getByText(/"context":"multiplied".*"multiplier":"1,5"/)
        ).toBeInTheDocument();
    });

    it("closes through the overlay on later", () => {
        const onClose = vi.fn();
        render(
            <PromotionLaunchModal
                promotion={promotionOf(2)}
                onClose={onClose}
            />
        );

        fireEvent.click(screen.getByText("wallet.promotion.launch.close"));

        expect(onClose).toHaveBeenCalled();
        expect(trackEvent).toHaveBeenCalledWith("promotion_screen_closed", {
            code: "CHRISTMAS_26",
            action: "close",
        });
    });

    it("leaves every modal for the Explorer", () => {
        render(
            <PromotionLaunchModal
                promotion={promotionOf(2)}
                onClose={vi.fn()}
            />
        );

        fireEvent.click(screen.getByText("wallet.promotion.launch.cta"));

        expect(navigate).toHaveBeenCalledWith({ to: "/explorer" });
        expect(modalStore.getState().modal).toBeNull();
        expect(trackEvent).toHaveBeenCalledWith("promotion_screen_closed", {
            code: "CHRISTMAS_26",
            action: "explorer",
        });
    });
});
