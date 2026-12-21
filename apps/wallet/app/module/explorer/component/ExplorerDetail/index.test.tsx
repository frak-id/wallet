import type { ExplorerMerchantItem } from "@frak-labs/backend-elysia/orchestration/schemas";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { enTranslate } from "@/tests/helpers/enTranslate";
import { beforeEach, describe, expect, test } from "@/tests/vitest-fixtures";
import type { CampaignView } from "../../campaignView";
import type { RewardOffer } from "../../rewardOffer";
import { ExplorerDetail } from "./index";

const mocks = vi.hoisted(() => ({
    offer: {} as RewardOffer,
    view: null as CampaignView | null,
    mergeToken: undefined as string | undefined,
    trackEvent: vi.fn(),
}));

const liveView: CampaignView = {
    status: "live",
    isPlan: false,
    headlineUpTo: false,
    headlineFrom: false,
    headlinePercent: false,
    refereePlanUpTo: false,
    refereePlanFrom: false,
    refereePlanPercent: false,
    isImmediate: true,
    hasProductScope: false,
};

const purchaseOffer: RewardOffer = {
    purchase: {
        source: "standard",
        cashback: {
            payoutType: "percentage",
            percent: 5,
            percentOf: "purchase_amount",
        },
        amount: "5 %",
    },
};

vi.mock("react-i18next", () => ({
    useTranslation: () => ({ t: enTranslate }),
    Trans: () => null,
}));

vi.mock("@tanstack/react-query", () => ({
    useQuery: () => ({ data: mocks.mergeToken }),
}));

vi.mock("@frak-labs/wallet-shared", async () => {
    const { createStore } = await import("zustand");
    return {
        buildSharingLink: () => undefined,
        clientIdStore: createStore(() => ({ clientId: undefined })),
        sessionStore: createStore(() => ({ session: undefined })),
        ExternalLink: (
            await import(
                "@frak-labs/wallet-shared/common/component/ExternalLink"
            )
        ).ExternalLink,
        mergeTokenQueryOptions: () => ({ queryKey: [], queryFn: vi.fn() }),
        trackEvent: mocks.trackEvent,
        ua: { isMobile: true },
        useCopyToClipboardWithState: () => ({ copied: false, copy: vi.fn() }),
        useShareLink: () => ({ mutate: vi.fn(), canShare: false }),
    };
});

vi.mock("../../campaignView", () => ({ useCampaignView: () => mocks.view }));
vi.mock("../../rewardOffer", () => ({ useRewardOffer: () => mocks.offer }));
vi.mock("../../hook/useAffiliateShareLink", () => ({
    useAffiliateShareLink: () => ({
        link: undefined,
        isLoading: false,
        create: vi.fn(),
        isCreating: false,
        isCreateError: false,
    }),
}));
vi.mock("../RewardOfferLines", () => ({ RewardOfferLines: () => null }));
vi.mock("./CampaignInfoSection", () => ({ CampaignInfoSection: () => null }));

function merchant(
    overrides: Partial<ExplorerMerchantItem> = {}
): ExplorerMerchantItem {
    return {
        id: "m1",
        name: "Brand",
        domain: "brand.example",
        explorerConfig: {
            heroImageUrl: "https://cdn.example/hero-1.jpg",
            heroImageUrls: ["https://cdn.example/hero-2.jpg"],
        },
        activeCampaignCount: 0,
        integration: "native",
        popularity: 0,
        views: 0,
        recent: null,
        expiring: null,
        reward: null,
        ...overrides,
    };
}

const buyLink = () => screen.queryByRole("link", { name: "Shop at Brand" });

describe("ExplorerDetail", () => {
    beforeEach(() => {
        mocks.offer = {};
        mocks.view = liveView;
        mocks.mergeToken = undefined;
        mocks.trackEvent.mockClear();
    });

    test("hero slider opts out of the overlay edge swipe so a drag changes slide", () => {
        HTMLElement.prototype.scrollTo = vi.fn();
        const { container } = render(
            <ExplorerDetail merchant={merchant()} onClose={vi.fn()} />
        );

        const slider = container.querySelector("[data-owns-horizontal-drag]");

        expect(slider).not.toBeNull();
        expect(slider?.querySelectorAll("img")).toHaveLength(2);
    });

    test("buy link goes to the merchant with its utm params and the merge token", () => {
        mocks.offer = purchaseOffer;
        mocks.mergeToken = "merge-token";
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        expect(buyLink()?.getAttribute("href")).toBe(
            "https://brand.example/?utm_source=frak&utm_medium=explorer&utm_campaign=m1&fmt=merge-token"
        );
    });

    test("buy link skips the merge token while none is available", () => {
        mocks.offer = purchaseOffer;
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        expect(buyLink()?.getAttribute("href")).toBe(
            "https://brand.example/?utm_source=frak&utm_medium=explorer&utm_campaign=m1"
        );
    });

    test("buy link sits above the share button", () => {
        mocks.offer = purchaseOffer;
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        const buy = screen.getByRole("link", { name: "Shop at Brand" });
        const share = screen.getByRole("button", { name: "Share and earn" });

        expect(
            buy.compareDocumentPosition(share) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    test("reports each buy click with the merchant", () => {
        mocks.offer = purchaseOffer;
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        fireEvent.click(screen.getByRole("link", { name: "Shop at Brand" }));

        expect(mocks.trackEvent).toHaveBeenCalledWith("explorer_shop_clicked", {
            merchant_id: "m1",
        });
    });

    test("a merchant with an unparseable domain shows its name as plain text, without link or buy button", () => {
        mocks.offer = purchaseOffer;
        render(
            <ExplorerDetail
                merchant={merchant({ domain: "" })}
                onClose={vi.fn()}
            />
        );

        const title = screen.getByRole("heading", { level: 1 });

        expect(title.textContent).toBe("Brand");
        expect(within(title).queryByRole("link")).toBeNull();
        expect(buyLink()).toBeNull();
        expect(
            screen.getByRole("button", { name: "Share and earn" })
        ).toBeVisible();
    });

    test("no buy link before the campaign starts", () => {
        mocks.offer = purchaseOffer;
        mocks.view = { ...liveView, status: "upcoming" };
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        expect(buyLink()).toBeNull();
        expect(
            screen.getByRole("button", { name: "Share and earn" })
        ).toBeVisible();
    });

    test("no buy link without a cashback to claim", () => {
        mocks.offer = { share: { amount: "18 €" } };
        render(<ExplorerDetail merchant={merchant()} onClose={vi.fn()} />);

        expect(buyLink()).toBeNull();
        expect(
            screen.getByRole("button", { name: "Share and earn" })
        ).toBeVisible();
    });

    test("no buy link for an affiliate merchant, whose share link comes first", () => {
        mocks.offer = purchaseOffer;
        render(
            <ExplorerDetail
                merchant={merchant({ integration: "affiliate" })}
                onClose={vi.fn()}
            />
        );

        expect(buyLink()).toBeNull();
        expect(
            screen.getByRole("button", { name: "Create my sharing link" })
        ).toBeVisible();
    });
});
