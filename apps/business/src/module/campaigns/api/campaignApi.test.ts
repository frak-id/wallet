import { beforeEach, describe, expect, it, vi } from "vitest";

const { listGet, configGet, publishPost, resumePost, membersPost, countPost } =
    vi.hoisted(() => ({
        listGet: vi.fn(),
        configGet: vi.fn(),
        publishPost: vi.fn(),
        resumePost: vi.fn(),
        membersPost: vi.fn(),
        countPost: vi.fn(),
    }));

vi.mock("@/api/backendClient", () => ({
    authenticatedBackendApi: {
        merchant: Object.assign(
            vi.fn(() => ({
                campaigns: Object.assign(
                    vi.fn(() => ({
                        get: configGet,
                        publish: { post: publishPost },
                        resume: { post: resumePost },
                    })),
                    { get: listGet }
                ),
            })),
            {
                members: { post: membersPost, count: { post: countPost } },
            }
        ),
    },
}));

import {
    getMerchantMembers,
    getMerchantsMembersCount,
} from "@/module/members/api/getMerchantMembers";
import {
    getCampaignConfig,
    getMerchantCampaigns,
    isSubscriptionProviderRequired,
    publishCampaign,
    resumeCampaign,
} from "./campaignApi";

const serverError = { status: 500, value: "Internal Server Error" };

describe("business list fetchers on a backend error", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("getMerchantCampaigns throws instead of returning an empty list", async () => {
        listGet.mockResolvedValue({ data: null, error: serverError });
        await expect(
            getMerchantCampaigns({ merchantId: "m1", isDemoMode: false })
        ).rejects.toThrow("Failed to load campaigns");
    });

    it("getCampaignConfig returns null for a 404", async () => {
        configGet.mockResolvedValue({
            data: null,
            error: { status: 404, value: "Campaign not found" },
        });
        await expect(
            getCampaignConfig({
                merchantId: "m1",
                campaignId: "c1",
                isDemoMode: false,
            })
        ).resolves.toBeNull();
    });

    it("getCampaignConfig throws on any other error", async () => {
        configGet.mockResolvedValue({ data: null, error: serverError });
        await expect(
            getCampaignConfig({
                merchantId: "m1",
                campaignId: "c1",
                isDemoMode: false,
            })
        ).rejects.toThrow("Failed to load campaign");
    });

    it("getMerchantMembers throws instead of returning no members", async () => {
        membersPost.mockResolvedValue({ data: null, error: serverError });
        await expect(getMerchantMembers({}, false)).rejects.toThrow(
            "Failed to load members"
        );
    });

    it("getMerchantsMembersCount throws instead of returning 0", async () => {
        countPost.mockResolvedValue({ data: null, error: serverError });
        await expect(getMerchantsMembersCount({}, false)).rejects.toThrow(
            "Failed to load member count"
        );
    });
});

describe("publishCampaign", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    const publish = () =>
        publishCampaign({ merchantId: "m1", campaignId: "c1" }).catch(
            (error: unknown) => error
        );

    it("tells a missing subscription provider apart from other refusals", async () => {
        publishPost.mockResolvedValue({
            data: null,
            error: {
                status: 409,
                value: {
                    success: false,
                    code: "SUBSCRIPTION_PROVIDER_REQUIRED",
                    error: "Connect a subscription provider",
                },
            },
        });

        expect(isSubscriptionProviderRequired(await publish())).toBe(true);
    });

    it("keeps any other conflict a generic publish failure", async () => {
        publishPost.mockResolvedValue({
            data: null,
            error: {
                status: 409,
                value: {
                    success: false,
                    code: "INVALID_TRANSITION",
                    error: "Cannot publish",
                },
            },
        });

        const error = await publish();
        expect(isSubscriptionProviderRequired(error)).toBe(false);
        expect(error).toBeInstanceOf(Error);
    });
});

describe("resumeCampaign", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    const resume = () =>
        resumeCampaign({ merchantId: "m1", campaignId: "c1" }).catch(
            (error: unknown) => error
        );

    it("tells a missing subscription provider apart from other refusals", async () => {
        resumePost.mockResolvedValue({
            data: null,
            error: {
                status: 409,
                value: {
                    success: false,
                    code: "SUBSCRIPTION_PROVIDER_REQUIRED",
                    error: "Connect a subscription provider",
                },
            },
        });

        expect(isSubscriptionProviderRequired(await resume())).toBe(true);
    });

    it("keeps a plain-text refusal a generic resume failure", async () => {
        resumePost.mockResolvedValue({
            data: null,
            error: { status: 404, value: "Campaign not found" },
        });

        const error = await resume();
        expect(isSubscriptionProviderRequired(error)).toBe(false);
        expect(error).toBeInstanceOf(Error);
    });
});
