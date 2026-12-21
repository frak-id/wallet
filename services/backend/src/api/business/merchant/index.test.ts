import { Elysia } from "elysia";
import { describe, expect, it, vi } from "vitest";

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const TOKEN = "0x0000000000000000000000000000000000000001";

const merchant = {
    id: MERCHANT_ID,
    domain: "example.com",
    allowedDomains: [],
    allowedPackageIds: [],
    name: "Example",
    ownerWallet: null,
    bankAddress: null,
    defaultRewardToken: TOKEN,
    explorerConfig: null,
    explorerEnabledAt: null,
    explorerHiddenAt: null as Date | null,
    verifiedAt: null,
    createdAt: null,
};

const findByIdFresh = vi.fn(async () => merchant);
const getWebhookByMerchantId = vi.fn();
const statusOf = vi.fn();

vi.mock("../../../domain/merchant", () => ({
    MerchantContext: {
        repositories: {
            merchant: { findByIdFresh: () => findByIdFresh() },
        },
    },
}));
vi.mock("../../../domain/affiliate", () => ({
    AffiliateContext: {
        repositories: {
            affiliateBrand: {
                findByMerchantId: vi.fn().mockResolvedValue(null),
            },
        },
    },
}));
vi.mock("../../../domain/business-auth", () => ({
    BusinessAuthContext: {},
}));
vi.mock("../../../domain/purchases/context", () => ({
    PurchasesContext: {
        repositories: {
            purchase: {
                getWebhookByMerchantId: (...args: unknown[]) =>
                    getWebhookByMerchantId(...args),
            },
        },
        services: {
            subscriptionConnection: {
                statusOf: (...args: unknown[]) => statusOf(...args),
            },
        },
    },
}));
vi.mock("../middleware/session", () => ({
    isPlatformAdminAuth: vi.fn().mockResolvedValue(false),
    businessSessionContext: new Elysia({ name: "test-session" }).derive(
        { as: "global" },
        () => ({
            businessSession: null,
            shopifySession: { dest: "example.myshopify.com" },
            getMerchantPermissions: async () => ({ read: true }),
        })
    ),
}));

vi.mock("./admins", async () => ({
    merchantAdminsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./affiliateReporting", async () => ({
    merchantAffiliateReportingRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./allowedDomains", async () => ({
    merchantAllowedDomainsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./allowedPackageIds", async () => ({
    merchantAllowedPackageIdsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./bank", async () => ({
    merchantBankRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./billingRoutes", async () => ({
    merchantBillingRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./campaignDetails", async () => ({
    merchantCampaignDetailsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./campaignOverview", async () => ({
    merchantCampaignOverviewRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./campaigns", async () => ({
    merchantCampaignsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./explorer", async () => ({
    merchantExplorerRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./media", async () => ({
    merchantMediaRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./members", async () => ({
    merchantMembersRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./registration", async () => ({
    merchantRegistrationRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./sdkConfig", async () => ({
    merchantSdkConfigRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./subscriptions", async () => ({
    merchantSubscriptionsRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./transfer", async () => ({
    merchantTransferRoutes: new (await import("elysia")).Elysia(),
}));
vi.mock("./webhooks", async () => ({
    merchantWebhooksRoutes: new (await import("elysia")).Elysia(),
}));

import { merchantRoutes } from "./index";

async function getMerchant() {
    const response = await merchantRoutes.handle(
        new Request(`http://localhost/merchant/${MERCHANT_ID}`)
    );
    expect(response.status).toBe(200);
    return response.json();
}

describe("GET /merchant/:merchantId subscription status", () => {
    it("reports a rejected token as rejected", async () => {
        getWebhookByMerchantId.mockResolvedValue({
            subscriptionProvider: "recharge",
        });
        statusOf.mockReturnValue({
            provider: "recharge",
            lastError: { at: "2026-01-01T00:00:00.000Z" },
            disconnectedAt: null,
        });

        await expect(getMerchant()).resolves.toMatchObject({
            subscriptionProvider: "recharge",
            subscriptionStatus: "rejected",
        });
    });

    it("reports a provider without an error as connected", async () => {
        getWebhookByMerchantId.mockResolvedValue({
            subscriptionProvider: "recharge",
        });
        statusOf.mockReturnValue({
            provider: "recharge",
            lastError: null,
            disconnectedAt: null,
        });

        await expect(getMerchant()).resolves.toMatchObject({
            subscriptionProvider: "recharge",
            subscriptionStatus: "connected",
        });
    });

    it("reports no status without a provider", async () => {
        getWebhookByMerchantId.mockResolvedValue(null);
        statusOf.mockReturnValue({
            provider: null,
            lastError: null,
            disconnectedAt: null,
        });

        await expect(getMerchant()).resolves.toMatchObject({
            subscriptionProvider: null,
            subscriptionStatus: null,
        });
    });

    it("reports a disconnected merchant without a provider even though the column keeps it", async () => {
        getWebhookByMerchantId.mockResolvedValue({
            subscriptionProvider: "recharge",
        });
        statusOf.mockReturnValue({
            provider: null,
            lastError: null,
            disconnectedAt: "2026-11-26T12:00:00.000Z",
        });

        await expect(getMerchant()).resolves.toMatchObject({
            subscriptionProvider: null,
            subscriptionStatus: null,
        });
    });
});

describe("GET /merchant/:merchantId id validation", () => {
    it.each(["not-a-uuid", `urn:uuid:${MERCHANT_ID}`])(
        "rejects %s with a 422 before any lookup",
        async (merchantId) => {
            const response = await merchantRoutes.handle(
                new Request(`http://localhost/merchant/${merchantId}`)
            );

            expect(response.status).toBe(422);
            expect(findByIdFresh).not.toHaveBeenCalled();
        }
    );
});

describe("GET /merchant/:merchantId explorerHiddenAt", () => {
    it("tells the merchant when Frak hid its listing", async () => {
        merchant.explorerHiddenAt = new Date("2026-12-12T09:00:00.000Z");

        await expect(getMerchant()).resolves.toMatchObject({
            explorerHiddenAt: "2026-12-12T09:00:00.000Z",
        });
    });

    it("reports null for a listing Frak did not hide", async () => {
        merchant.explorerHiddenAt = null;

        await expect(getMerchant()).resolves.toMatchObject({
            explorerHiddenAt: null,
        });
    });
});
