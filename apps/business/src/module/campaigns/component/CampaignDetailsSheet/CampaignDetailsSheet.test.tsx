import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CampaignListItemWithActions } from "@/types/Campaign";

const merchantState = vi.hoisted(() => ({
    subscriptionStatus: undefined as string | undefined,
}));
const detailsState = vi.hoisted(() => ({
    subscription: undefined as object | undefined,
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        i18n: { language: "en" },
    }),
}));

vi.mock("@tanstack/react-query", () => ({
    useQuery: () => ({
        data: {
            ambassadorStats: { total: 3 },
            subscription: detailsState.subscription,
        },
    }),
}));

vi.mock("@/module/campaigns/queries/queryOptions", () => ({
    campaignDetailsQueryOptions: () => ({}),
}));

vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: () => false,
}));

vi.mock("@/module/common/hook/useActiveMerchantId", () => ({
    useActiveMerchantId: () => "merchant-1",
}));

vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({
        data: { subscriptionStatus: merchantState.subscriptionStatus },
    }),
}));

vi.mock("@/module/merchant/hook/useReadOnlyMerchant", () => ({
    useReadOnlyMerchant: () => false,
}));

vi.mock("@/module/common/component/SheetCloseToolbar", () => ({
    SheetCloseToolbar: () => null,
}));

vi.mock("@/module/campaigns/component/TableCampaigns/CampaignStateTag", () => ({
    CampaignStateTag: () => null,
}));

vi.mock("./AmbassadorsTab", () => ({ AmbassadorsTab: () => null }));
vi.mock("./ConfigTab", () => ({ ConfigTab: () => null }));
vi.mock("./EditCampaignButton", () => ({ EditCampaignButton: () => null }));
vi.mock("./ExportButton", () => ({ ExportButton: () => null }));
vi.mock("./FunnelRoiTab", () => ({ FunnelRoiTab: () => null }));

import { CampaignDetailsSheet } from "./index";

const campaign = {
    id: "campaign-1",
    name: "Campaign",
    status: "active",
    actions: { canEdit: false },
} as unknown as CampaignListItemWithActions;

const subscriptionStats = {
    currency: "EUR",
    livePlans: 1,
    stepsPaid: 1,
    reserved: 1,
    paid: 1,
};

describe("CampaignDetailsSheet subscription notice", () => {
    beforeEach(() => {
        merchantState.subscriptionStatus = undefined;
        detailsState.subscription = undefined;
    });

    it("warns on a subscription campaign while the provider token is rejected", () => {
        merchantState.subscriptionStatus = "rejected";
        detailsState.subscription = subscriptionStats;

        render(
            <CampaignDetailsSheet campaign={campaign} onOpenChange={vi.fn()} />
        );

        expect(
            screen.getByText("merchantEdit.subscriptionRejected")
        ).toBeInTheDocument();
    });

    it("stays quiet on a campaign that is not a subscription", () => {
        merchantState.subscriptionStatus = "rejected";

        render(
            <CampaignDetailsSheet campaign={campaign} onOpenChange={vi.fn()} />
        );

        expect(
            screen.queryByText("merchantEdit.subscriptionRejected")
        ).not.toBeInTheDocument();
    });

    it("stays quiet while the provider token is healthy", () => {
        merchantState.subscriptionStatus = "connected";
        detailsState.subscription = subscriptionStats;

        render(
            <CampaignDetailsSheet campaign={campaign} onOpenChange={vi.fn()} />
        );

        expect(
            screen.queryByText("merchantEdit.subscriptionRejected")
        ).not.toBeInTheDocument();
    });
});
