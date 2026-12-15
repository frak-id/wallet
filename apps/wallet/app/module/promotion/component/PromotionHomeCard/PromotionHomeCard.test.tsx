import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { live, navigate, trackEvent } = vi.hoisted(() => ({
    live: { current: null as unknown },
    navigate: vi.fn(),
    trackEvent: vi.fn(),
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
vi.mock("@/module/explorer/hook/useLivePromotion", () => ({
    useLivePromotion: () => live.current,
}));

import { PromotionHomeCard } from "./index";

const live2 = (code: string) => ({
    code,
    name: "Christmas 2026",
    multiplier: 2,
    recipients: ["referrer"],
    startsAt: "2026-12-01T00:00:00+01:00",
    endsAt: "2027-01-01T00:00:00+01:00",
    regularReward: 18,
});

describe("PromotionHomeCard", () => {
    beforeEach(() => {
        navigate.mockClear();
        trackEvent.mockClear();
    });

    it("renders nothing without a live promotion", () => {
        live.current = null;
        const { container } = render(<PromotionHomeCard />);

        expect(container).toBeEmptyDOMElement();
    });

    it("announces the promotion with its end day", () => {
        live.current = live2("CHRISTMAS_26");
        render(<PromotionHomeCard />);

        expect(screen.getByText("×2")).toBeInTheDocument();
        expect(
            screen.getByText("explorer.promotion.christmasTitle")
        ).toBeInTheDocument();
        expect(
            screen.getByText("explorer.promotion.doubled")
        ).toBeInTheDocument();
        expect(
            screen.getByText('wallet.promotion.homeLine:{"date":"31 décembre"}')
        ).toBeInTheDocument();
    });

    it("gives any other code the generic title", () => {
        live.current = live2("SPRING_27");
        render(<PromotionHomeCard />);

        expect(
            screen.getByText("explorer.promotion.genericTitle")
        ).toBeInTheDocument();
    });

    it("opens the Explorer and reports the click", () => {
        live.current = live2("CHRISTMAS_26");
        render(<PromotionHomeCard />);

        fireEvent.click(screen.getByRole("button"));

        expect(navigate).toHaveBeenCalledWith({ to: "/explorer" });
        expect(trackEvent).toHaveBeenCalledWith("promotion_home_card_clicked", {
            code: "CHRISTMAS_26",
        });
    });
});
