import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { subscriptionProviderRequiredError } from "@/module/campaigns/api/campaignApi";
import { campaignStore } from "@/stores/campaignStore";

const { publishCampaign, fetchMerchant } = vi.hoisted(() => ({
    publishCampaign: vi.fn(),
    fetchMerchant: vi.fn(),
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        i18n: { language: "en" },
    }),
}));
vi.mock("@tanstack/react-router", () => ({
    useNavigate: () => vi.fn(),
    useParams: () => ({}),
    useLocation: () => ({ pathname: "/m/m1/campaigns/draft/c1/validation" }),
}));
vi.mock("@/module/campaigns/hook/useSaveCampaign", () => ({
    useSaveCampaign: () => ({
        mutateAsync: async () => ({ id: "c1" }),
        mutate: vi.fn(),
        isPending: false,
    }),
}));
vi.mock("@/module/campaigns/hook/useStatusTransition", () => ({
    useStatusTransition: () => ({ mutateAsync: publishCampaign }),
}));
vi.mock("@/module/campaigns/hook/useCampaignCurrencyGlyph", () => ({
    useCampaignCurrencyGlyph: () => "€",
}));
vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: () => false,
}));
vi.mock("@/module/common/hook/useActiveMerchantId", () => ({
    useActiveMerchantId: () => "m1",
}));
vi.mock("@/module/merchant/hook/useMerchant", () => ({
    useMerchant: () => ({ data: undefined }),
}));
vi.mock("@/module/merchant/queries/queryOptions", () => ({
    merchantQueryOptions: (merchantId: string) => ({
        queryKey: ["merchant", merchantId],
        queryFn: fetchMerchant,
    }),
}));

import { ValidationCampaign } from "./index";

const PROVIDER_REQUIRED = "campaigns.create.validation.providerRequired";
const PUBLISH_ERROR = "campaigns.create.validation.publishError";

function renderStep({
    subscription,
    provider,
    publishError,
}: {
    subscription: boolean;
    provider: "recharge" | null;
    publishError?: Error;
}) {
    vi.resetAllMocks();
    fetchMerchant.mockResolvedValue({ subscriptionProvider: provider });
    if (publishError) publishCampaign.mockRejectedValue(publishError);
    act(() =>
        campaignStore.getState().updateDraft((draft) => ({
            ...draft,
            merchantId: "m1",
            rule: {
                ...draft.rule,
                subscription: subscription ? {} : undefined,
            },
        }))
    );
    onTestFinished(() => campaignStore.getState().reset());
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={client}>
            <ValidationCampaign />
        </QueryClientProvider>
    );
    fireEvent.click(
        screen.getByRole("button", { name: "campaigns.create.actions.publish" })
    );
}

describe("ValidationCampaign publish", () => {
    it("checks the connection again and asks to connect Recharge when it is gone", async () => {
        renderStep({ subscription: true, provider: null });

        expect(await screen.findByText(PROVIDER_REQUIRED)).toBeInTheDocument();
        expect(fetchMerchant).toHaveBeenCalled();
        expect(publishCampaign).not.toHaveBeenCalled();
    });

    it("asks to connect Recharge when the backend refuses the publish", async () => {
        renderStep({
            subscription: true,
            provider: "recharge",
            publishError: subscriptionProviderRequiredError(),
        });

        expect(await screen.findByText(PROVIDER_REQUIRED)).toBeInTheDocument();
        expect(screen.queryByText(PUBLISH_ERROR)).not.toBeInTheDocument();
    });

    it("publishes a subscription campaign once the connection is confirmed", async () => {
        renderStep({ subscription: true, provider: "recharge" });

        await waitFor(() =>
            expect(publishCampaign).toHaveBeenCalledWith({
                merchantId: "m1",
                campaignId: "c1",
                action: "publish",
            })
        );
    });

    it("publishes a regular campaign without checking the connection", async () => {
        renderStep({ subscription: false, provider: null });

        await waitFor(() => expect(publishCampaign).toHaveBeenCalled());
        expect(fetchMerchant).not.toHaveBeenCalled();
    });

    it("keeps the generic message for any other publish failure", async () => {
        renderStep({
            subscription: false,
            provider: null,
            publishError: new Error("Failed to publish"),
        });

        expect(await screen.findByText(PUBLISH_ERROR)).toBeInTheDocument();
    });
});
