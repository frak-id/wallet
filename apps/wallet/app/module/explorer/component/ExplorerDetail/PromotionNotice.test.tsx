import { render } from "@testing-library/react";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import type { OfferPromotion, RewardOffer } from "../../rewardOffer";
import { PromotionNotice } from "./PromotionNotice";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, string>) =>
            options ? `${key}:${Object.values(options).join("|")}` : key,
    }),
}));

const fixed = {
    payoutType: "fixed",
    amount: { amount: 5, eurAmount: 5, usdAmount: 5, gbpAmount: 5 },
} as const;

function promotion(regular: RewardOffer): OfferPromotion {
    return {
        code: "CHRISTMAS_26",
        name: "Christmas 2026",
        multiplier: 2,
        formattedEnd: "31 décembre",
        regular,
    };
}

describe("PromotionNotice", () => {
    test("renders nothing outside a promotion", () => {
        const { container } = render(
            <PromotionNotice
                offer={{ share: { amount: "36 €" } }}
                merchantName="Harmo"
            />
        );
        expect(container).toBeEmptyDOMElement();
    });

    test("tells a welcome user what their first purchase earns instead of the regular amount", () => {
        const offer: RewardOffer = {
            purchase: {
                source: "welcome",
                cashback: fixed,
                welcomeBonus: fixed,
                amount: "46 €",
            },
            share: { amount: "36 €" },
            promotion: promotion({
                purchase: {
                    source: "welcome",
                    cashback: fixed,
                    welcomeBonus: fixed,
                    amount: "23 €",
                },
                share: { amount: "18 €" },
            }),
        };
        const { getByText } = render(
            <PromotionNotice offer={offer} merchantName="Harmo" />
        );
        expect(
            getByText("explorer.promotion.christmasTitle*")
        ).toBeInTheDocument();
        expect(getByText("explorer.promotion.doubled")).toBeInTheDocument();
        expect(
            getByText("explorer.promotion.welcome:Harmo|46 €|23 €")
        ).toBeInTheDocument();
        expect(
            getByText("*explorer.promotion.validUntil:31 décembre")
        ).toBeInTheDocument();
    });

    test("uses the purchase line for a referred user's cashback", () => {
        const offer: RewardOffer = {
            purchase: { source: "friend", cashback: fixed, amount: "10 €" },
            promotion: promotion({
                purchase: { source: "friend", cashback: fixed, amount: "5 €" },
            }),
        };
        const { getByText } = render(
            <PromotionNotice offer={offer} merchantName="Harmo" />
        );
        expect(
            getByText("explorer.promotion.purchase:Harmo|10 €|5 €")
        ).toBeInTheDocument();
    });

    test("falls back to the referral line when the cashback is not boosted", () => {
        const offer: RewardOffer = {
            purchase: { source: "friend", cashback: fixed, amount: "5 €" },
            share: { amount: "36 €" },
            promotion: promotion({
                purchase: { source: "friend", cashback: fixed, amount: "5 €" },
                share: { amount: "18 €" },
            }),
        };
        const { getByText, queryByText } = render(
            <PromotionNotice offer={offer} merchantName="Harmo" />
        );
        expect(
            getByText("explorer.promotion.share:36 €|18 €")
        ).toBeInTheDocument();
        expect(queryByText(/explorer\.promotion\.purchase/)).toBeNull();
    });
});
