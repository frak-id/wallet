import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Campaign } from "@/types/Campaign";

const query = vi.hoisted(() => ({ campaign: undefined as unknown }));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) =>
            options ? `${key} ${JSON.stringify(options)}` : key,
        i18n: { language: "en" },
    }),
}));

vi.mock("@tanstack/react-query", () => ({
    useQuery: () => ({ data: query.campaign, isPending: false }),
}));

vi.mock("@/module/campaigns/queries/queryOptions", () => ({
    campaignConfigQueryOptions: () => ({}),
}));

vi.mock("@/module/campaigns/hook/useUpdateCampaignConfig", () => ({
    useUpdateCampaignConfig: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@/module/common/atoms/demoMode", () => ({
    useIsDemoMode: () => true,
}));

vi.mock("@/module/common/hook/useActiveMerchantId", () => ({
    useActiveMerchantId: () => "merchant-1",
}));

vi.mock("@/module/merchant/hook/useReadOnlyMerchant", () => ({
    useReadOnlyMerchant: () => true,
}));

import { ConfigTab } from "./ConfigTab";

const REFERRAL_ONLY = {
    field: "attribution.referrerIdentityGroupId",
    operator: "exists",
    value: true,
} as const;
const MIN_ORDER = {
    field: "purchase.amount",
    operator: "gte",
    value: 20,
} as const;

function campaign(rule: Partial<Campaign["rule"]>): Campaign {
    return {
        id: "camp",
        merchantId: "merchant-1",
        name: "Campaign",
        status: "active",
        priority: 1,
        rule: { trigger: "purchase", conditions: [], rewards: [], ...rule },
        metadata: null,
        budgetConfig: null,
        budgetUsed: null,
        expiresAt: null,
        publishedAt: null,
        createdAt: "2026-11-01T00:00:00Z",
        updatedAt: "2026-11-01T00:00:00Z",
        bankDistributionStatus: null,
    } as Campaign;
}

const CONFIG = "campaigns.details.config";

/** A minimum-amount chip: the given field label, then the amount with its currency. */
const chip = (field: string) => (text: string) =>
    text.startsWith(`${CONFIG}.${field}`) && text.endsWith(" 20\u00a0€");

describe("ConfigTab", () => {
    beforeEach(() => {
        query.campaign = undefined;
    });

    it("words a subscription campaign by its plan, not by the order trigger", () => {
        query.campaign = campaign({
            conditions: [REFERRAL_ONLY, MIN_ORDER],
            rewards: [
                {
                    recipient: "referrer",
                    type: "token",
                    amountType: "fixed",
                    amount: 5,
                    cycles: { from: 1, to: 6 },
                },
            ],
            defaultLockupSeconds: 14 * 86400,
            subscription: { stepBy: "cycle", inactivityDays: 60 },
        });
        render(<ConfigTab campaignId="camp" />);

        expect(
            screen.getByText(`${CONFIG}.subscription.trigger`)
        ).toBeInTheDocument();
        expect(screen.queryByText(`${CONFIG}.trigger.purchase`)).toBeNull();
        expect(
            screen.getByText(`${CONFIG}.subscription.productsAll`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${CONFIG}.subscription.conditionsDescription`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(chip("subscription.firstPaymentAmount"), {
                normalizer: (text) => text,
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(/subscription\.lockupValue/)
        ).toBeInTheDocument();
    });

    it("names the wizard's toggles on any campaign and prices order amounts", () => {
        query.campaign = campaign({
            conditions: [
                REFERRAL_ONLY,
                MIN_ORDER,
                {
                    field: "purchase.isSubscription",
                    operator: "neq",
                    value: true,
                },
            ],
        });
        render(<ConfigTab campaignId="camp" />);

        expect(
            screen.getByText(`${CONFIG}.trigger.purchase`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${CONFIG}.conditions.referralOnly`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(`${CONFIG}.conditions.subscriptionsExcluded`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(chip("conditions.field.purchase_amount"), {
                normalizer: (text) => text,
            })
        ).toBeInTheDocument();
    });
});
