import { render } from "@testing-library/react";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import type { RewardOffer } from "../../rewardOffer";
import { RewardOfferLines } from "./index";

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

const boosted: RewardOffer = {
    purchase: { source: "friend", cashback: fixed, amount: "10 €" },
    share: { amount: "36 €" },
};

function promoted(regular: RewardOffer): RewardOffer {
    return {
        ...boosted,
        promotion: {
            code: "CHRISTMAS_26",
            name: "Christmas 2026",
            multiplier: 2,
            formattedEnd: "31 décembre",
            regular,
        },
    };
}

function struck(container: HTMLElement) {
    return [...container.querySelectorAll("del")].map((d) => d.textContent);
}

describe("RewardOfferLines", () => {
    test("strikes the regular amount after each boosted one", () => {
        const offer = promoted({
            purchase: { source: "friend", cashback: fixed, amount: "5 €" },
            share: { amount: "18 €" },
        });
        const { container } = render(
            <RewardOfferLines offer={offer} size="body" />
        );
        expect(struck(container)).toEqual(["5 €", "18 €"]);
    });

    test("strikes nothing on a line the promotion leaves unchanged", () => {
        const offer = promoted({
            purchase: { source: "friend", cashback: fixed, amount: "10 €" },
            share: { amount: "18 €" },
        });
        const { container } = render(
            <RewardOfferLines offer={offer} size="body" />
        );
        expect(struck(container)).toEqual(["18 €"]);
    });

    test("strikes nothing outside a promotion", () => {
        const { container } = render(
            <RewardOfferLines offer={boosted} size="bodySmall" />
        );
        expect(struck(container)).toEqual([]);
    });
});
