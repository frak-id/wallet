import type { ExplorerMerchantItem } from "@frak-labs/backend-elysia/orchestration/schemas";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { describe, expect, test } from "@/tests/vitest-fixtures";
import type { RewardOffer } from "../../rewardOffer";
import { ExplorerCard } from "./index";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, string>) =>
            options ? `${key}:${Object.values(options).join("|")}` : key,
        i18n: { language: "en" },
    }),
}));

vi.mock("@frak-labs/wallet-shared", () => ({
    trackEvent: vi.fn(),
}));

vi.mock("../../campaignView", () => ({
    useCampaignView: () => null,
}));

const mockOffer = vi.fn<() => RewardOffer>();
vi.mock("../../rewardOffer", () => ({
    useRewardOffer: () => mockOffer(),
}));

const fixed = {
    payoutType: "fixed",
    amount: { amount: 5, eurAmount: 5, usdAmount: 5, gbpAmount: 5 },
} as const;

function merchant(): ExplorerMerchantItem {
    return {
        id: "m1",
        name: "Brand",
        domain: "brand.example",
        explorerConfig: null,
        activeCampaignCount: 0,
        integration: "native",
        popularity: 0,
        views: 0,
        recent: null,
        expiring: null,
        reward: null,
    };
}

describe("ExplorerCard", () => {
    test("shows the cashback in green above the sharing amount", () => {
        mockOffer.mockReturnValue({
            purchase: {
                source: "welcome",
                cashback: fixed,
                welcomeBonus: fixed,
                amount: "10 €",
            },
            share: { amount: "5 €" },
        });

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        const cashback = getByText("explorer.offer.purchase:10 €");
        const sharing = getByText("explorer.detail.rewardPerReferral:5 €");
        expect(
            cashback.compareDocumentPosition(sharing) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(cashback.className).not.toBe(sharing.className);
    });

    test("shows only the cashback when sharing earns nothing", () => {
        mockOffer.mockReturnValue({
            purchase: { source: "standard", cashback: fixed, amount: "5 €" },
        });

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        expect(getByText("explorer.offer.purchase:5 €")).toBeInTheDocument();
    });

    test("shows only the sharing amount when buying earns nothing", () => {
        mockOffer.mockReturnValue({
            share: { amount: "5 €" },
        });

        const { getByText, queryByText } = render(
            <ExplorerCard merchant={merchant()} />
        );

        expect(
            getByText("explorer.detail.rewardPerReferral:5 €")
        ).toBeInTheDocument();
        expect(
            queryByText(/explorer\.offer\.purchase/)
        ).not.toBeInTheDocument();
    });

    test("draws no icon on the reward lines", () => {
        mockOffer.mockReturnValue({
            purchase: { source: "standard", cashback: fixed, amount: "5 €" },
            share: { amount: "5 €" },
        });

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        for (const text of [
            "explorer.offer.purchase:5 €",
            "explorer.detail.rewardPerReferral:5 €",
        ]) {
            expect(
                getByText(text).parentElement?.querySelector("svg")
            ).toBeNull();
        }
    });

    test("words a subscription plan ceiling as up to", () => {
        mockOffer.mockReturnValue({
            purchase: {
                source: "standard",
                cashback: fixed,
                amount: "50 €",
                isPlan: true,
                upTo: true,
            },
            share: { amount: "125 €", isPlan: true, upTo: true },
        });

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        expect(
            getByText("explorer.offer.purchasePlan:explorer.detail.upTo:50 €")
        ).toBeInTheDocument();
        expect(
            getByText(
                "explorer.detail.rewardPerReferralPlan:explorer.detail.upTo:125 €"
            )
        ).toBeInTheDocument();
    });

    test("words a plan floor as from, never up to", () => {
        mockOffer.mockReturnValue({
            purchase: {
                source: "standard",
                cashback: fixed,
                amount: "4 €",
                isPlan: true,
                from: true,
            },
            share: { amount: "10 €", isPlan: true, from: true },
        });

        const { getByText, queryByText } = render(
            <ExplorerCard merchant={merchant()} />
        );

        expect(
            getByText("explorer.offer.purchasePlan:explorer.detail.from:4 €")
        ).toBeInTheDocument();
        expect(
            getByText(
                "explorer.detail.rewardPerReferralPlan:explorer.detail.from:10 €"
            )
        ).toBeInTheDocument();
        expect(queryByText(/explorer\.detail\.upTo/)).not.toBeInTheDocument();
    });

    test("words a percentage plan as a share of each payment", () => {
        mockOffer.mockReturnValue({
            purchase: {
                source: "standard",
                cashback: fixed,
                amount: "20 %",
                isPlan: true,
                upTo: true,
                percent: true,
            },
            share: {
                amount: "20 %",
                isPlan: true,
                upTo: true,
                percent: true,
            },
        });

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        expect(
            getByText(
                "explorer.offer.purchasePlanPercent:explorer.detail.upTo:20 %"
            )
        ).toBeInTheDocument();
        expect(
            getByText(
                "explorer.detail.rewardPerReferralPlanPercent:explorer.detail.upTo:20 %"
            )
        ).toBeInTheDocument();
    });

    test("falls back to the domain without any reward", () => {
        mockOffer.mockReturnValue({});

        const { getByText } = render(<ExplorerCard merchant={merchant()} />);

        expect(getByText("brand.example")).toBeInTheDocument();
    });
});
