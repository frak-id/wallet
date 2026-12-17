import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Elysia } from "elysia";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    resetMockBusinessSession,
    setMockBusinessSession,
} from "../../../../test/mock/common";
import { CampaignContext } from "../../../domain/campaign";
import { MerchantContext } from "../../../domain/merchant";
import { PurchasesContext } from "../../../domain/purchases/context";
import {
    merchantCampaignsRoutes,
    resolveRewardToken,
    toMerchantRule,
    toRewardSummary,
} from "./campaigns";

const ROUTE_START = /^\s*\.(get|post|put|patch|delete|all|head|options)\(/;
const GUARD = /^\s*requireMerchantAccess:\s*true,$/m;

// Pinned: a route the regex stops matching fails here rather than silently
// dropping out of the guard check below.
const ROUTE_COUNTS: Record<string, number> = {
    "campaigns.ts": 9,
    "campaignDetails.ts": 1,
};

function routeBlocks(file: string): { method: string; body: string }[] {
    const lines = readFileSync(join(import.meta.dirname, file), "utf8").split(
        "\n"
    );
    const blocks: { method: string; body: string }[] = [];
    for (const line of lines) {
        const start = ROUTE_START.exec(line);
        if (start) {
            blocks.push({ method: start[1], body: "" });
            continue;
        }
        const current = blocks.at(-1);
        if (current) current.body += `${line}\n`;
    }
    return blocks;
}

describe.each(Object.keys(ROUTE_COUNTS))("%s authorization", (file) => {
    it("declares requireMerchantAccess on every route", () => {
        const blocks = routeBlocks(file);
        expect(blocks).toHaveLength(ROUTE_COUNTS[file]);

        const unguarded = blocks
            .filter((block) => !GUARD.test(block.body))
            .map((block) => block.method);
        expect(unguarded).toEqual([]);
    });
});

const MERCHANT_ID = "9c8b3e2a-1d4f-4a6b-8e2d-7f3a1b5c9d0e";
const CAMPAIGN_ID = "3f1c8d92-5b7e-4a10-9c2d-6e8f0a1b2c3d";

describe("campaign mutation without a session", () => {
    const app = new Elysia().use(merchantCampaignsRoutes);

    function request(method: string, path: string, body?: unknown) {
        return app.handle(
            new Request(`http://localhost/${MERCHANT_ID}/campaigns${path}`, {
                method,
                headers: { "content-type": "application/json" },
                ...(body ? { body: JSON.stringify(body) } : {}),
            })
        );
    }

    it("rejects an anonymous update", async () => {
        const response = await request("PUT", `/${CAMPAIGN_ID}`, {
            name: "renamed",
        });
        expect(response.status).toBe(401);
    });

    it.each([
        ["POST", `/${CAMPAIGN_ID}/publish`],
        ["POST", `/${CAMPAIGN_ID}/pause`],
        ["DELETE", `/${CAMPAIGN_ID}`],
    ])("rejects an anonymous %s %s", async (method, path) => {
        const response = await request(method, path);
        expect(response.status).toBe(401);
    });
});

describe("campaign id validation", () => {
    const app = new Elysia().use(merchantCampaignsRoutes);

    it.each([
        ["GET", `/${MERCHANT_ID}/campaigns/not-a-uuid`],
        ["POST", `/${MERCHANT_ID}/campaigns/not-a-uuid/publish`],
        ["DELETE", `/${MERCHANT_ID}/campaigns/not-a-uuid`],
        ["GET", `/not-a-uuid/campaigns/${CAMPAIGN_ID}`],
    ])("rejects %s %s with a 422 before auth", async (method, path) => {
        const response = await app.handle(
            new Request(`http://localhost${path}`, { method })
        );

        expect(response.status).toBe(422);
    });
});

describe("POST /:campaignId/publish", () => {
    const app = new Elysia().use(merchantCampaignsRoutes);
    const fixedReward = {
        recipient: "referrer" as const,
        type: "token" as const,
        amountType: "fixed" as const,
        amount: 5,
    };
    const campaign = (subscription: boolean) => ({
        id: CAMPAIGN_ID,
        merchantId: MERCHANT_ID,
        name: "Plan",
        status: "draft" as const,
        priority: 0,
        rule: {
            trigger: "purchase" as const,
            conditions: [],
            rewards: [
                subscription
                    ? { ...fixedReward, cycles: { from: 1, to: 3 } }
                    : fixedReward,
            ],
            ...(subscription ? { subscription: {} } : {}),
        },
        metadata: null,
        budgetConfig: null,
        budgetUsed: null,
        expiresAt: null,
        publishedAt: null,
        createdAt: new Date("2026-12-01T00:00:00Z"),
        updatedAt: new Date("2026-12-01T00:00:00Z"),
    });

    function setup({
        subscription,
        provider,
        lastError = null,
    }: {
        subscription: boolean;
        provider: "recharge" | null;
        lastError?: { at: string } | null;
    }) {
        setMockBusinessSession({
            wallet: "0x0000000000000000000000000000000000000003",
        });
        vi.spyOn(
            MerchantContext.repositories.merchant,
            "findById"
        ).mockResolvedValue(null);
        vi.spyOn(
            CampaignContext.services.management,
            "getById"
        ).mockResolvedValue(campaign(subscription) as never);
        const publish = vi
            .spyOn(CampaignContext.services.management, "publish")
            .mockResolvedValue({
                ...campaign(subscription),
                status: "active",
            } as never);
        const getWebhook = vi
            .spyOn(
                PurchasesContext.repositories.purchase,
                "getWebhookByMerchantId"
            )
            .mockResolvedValue(null);
        vi.spyOn(
            PurchasesContext.services.subscriptionConnection,
            "statusOf"
        ).mockReturnValue({
            provider,
            lastError,
            disconnectedAt: null,
        });
        return { publish, getWebhook };
    }

    const publishRequest = () =>
        app.handle(
            new Request(
                `http://localhost/${MERCHANT_ID}/campaigns/${CAMPAIGN_ID}/publish`,
                {
                    method: "POST",
                    headers: { "x-business-auth": "valid-token" },
                }
            )
        );

    const resumeRequest = () =>
        app.handle(
            new Request(
                `http://localhost/${MERCHANT_ID}/campaigns/${CAMPAIGN_ID}/resume`,
                {
                    method: "POST",
                    headers: { "x-business-auth": "valid-token" },
                }
            )
        );

    afterEach(() => {
        resetMockBusinessSession();
        vi.restoreAllMocks();
    });

    it("refuses to resume a subscription campaign whose provider was disconnected", async () => {
        setup({ subscription: true, provider: null });
        const resume = vi.spyOn(CampaignContext.services.management, "resume");

        const response = await resumeRequest();

        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({
            code: "SUBSCRIPTION_PROVIDER_REQUIRED",
        });
        expect(resume).not.toHaveBeenCalled();
    });

    it.each([
        { name: "a subscription campaign with a provider", subscription: true },
        { name: "a regular campaign without one", subscription: false },
    ])("resumes $name", async ({ subscription }) => {
        setup({ subscription, provider: subscription ? "recharge" : null });
        const resume = vi
            .spyOn(CampaignContext.services.management, "resume")
            .mockResolvedValue({
                ...campaign(subscription),
                status: "active",
            } as never);

        const response = await resumeRequest();

        expect(response.status).toBe(200);
        expect(resume).toHaveBeenCalledWith(CAMPAIGN_ID);
    });

    it("refuses a subscription campaign while no provider is connected", async () => {
        const { publish } = setup({ subscription: true, provider: null });

        const response = await publishRequest();

        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({
            code: "SUBSCRIPTION_PROVIDER_REQUIRED",
        });
        expect(publish).not.toHaveBeenCalled();
    });

    it("publishes a subscription campaign once a provider is connected", async () => {
        const { publish } = setup({ subscription: true, provider: "recharge" });

        const response = await publishRequest();

        expect(response.status).toBe(200);
        expect(publish).toHaveBeenCalledWith(CAMPAIGN_ID, undefined);
    });

    it("publishes a subscription campaign whose rejected token awaits repair", async () => {
        const { publish } = setup({
            subscription: true,
            provider: "recharge",
            lastError: { at: "2026-12-01T00:00:00.000Z" },
        });

        const response = await publishRequest();

        expect(response.status).toBe(200);
        expect(publish).toHaveBeenCalled();
    });

    it("publishes a regular campaign without looking at the provider", async () => {
        const { publish, getWebhook } = setup({
            subscription: false,
            provider: null,
        });

        const response = await publishRequest();

        expect(response.status).toBe(200);
        expect(publish).toHaveBeenCalled();
        expect(getWebhook).not.toHaveBeenCalled();
    });
});

describe("toMerchantRule", () => {
    it("drops the Frak Game hold from a merchant rule", () => {
        const rule = toMerchantRule(
            {
                trigger: "purchase",
                conditions: [],
                rewards: [],
                holdUntilReleased: true,
            },
            null
        );

        expect(rule).not.toHaveProperty("holdUntilReleased");
    });
});

describe("resolveRewardToken", () => {
    const eure = "0x0000000000000000000000000000000000000001";
    const usdc = "0x0000000000000000000000000000000000000002";
    const rule = (token?: `0x${string}`) => ({
        trigger: "purchase" as const,
        conditions: [],
        rewards: [
            {
                recipient: "referrer" as const,
                amountType: "fixed" as const,
                amount: 1,
                token,
            },
        ],
    });

    it("prefers the rule's own reward token", () => {
        expect(resolveRewardToken(rule(usdc), eure)).toBe(usdc);
    });

    it("falls back to the merchant default when the rule has no token", () => {
        expect(resolveRewardToken(rule(), eure)).toBe(eure);
    });

    it("is undefined without a rule token or merchant default", () => {
        expect(resolveRewardToken(rule(), null)).toBeUndefined();
    });
});

describe("toRewardSummary", () => {
    it("carries the plan steps of a subscription reward", () => {
        expect(
            toRewardSummary({
                recipient: "referrer",
                type: "token",
                amountType: "fixed",
                amount: 5,
                cycles: { from: 2, to: 5 },
            })
        ).toEqual({
            recipient: "referrer",
            amountType: "fixed",
            amount: 5,
            cycles: { from: 2, to: 5 },
        });
    });

    it("leaves cycles out of a one-shot reward", () => {
        const summary = toRewardSummary({
            recipient: "referee",
            type: "token",
            amountType: "percentage",
            percent: 10,
            percentOf: "purchase_amount",
        });

        expect(summary.cycles).toBeUndefined();
    });
});
