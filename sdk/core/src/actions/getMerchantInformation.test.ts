import type { Address } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FrakClient, MerchantReward } from "../types";
import { clearAllCache } from "../utils/cache";

const resolveMerchantId = vi.hoisted(() => vi.fn());
const getConfig = vi.hoisted(() => vi.fn());
const resolve = vi.hoisted(() => vi.fn());
const getMerchantRewards = vi.hoisted(() => vi.fn());

vi.mock("../config/sdkConfigStore", () => ({
    sdkConfigStore: { resolveMerchantId, getConfig, resolve },
}));
vi.mock("./getMerchantRewards", () => ({ getMerchantRewards }));

import { getMerchantInformation } from "./getMerchantInformation";

const REWARD: MerchantReward = {
    token: "0x1234567890123456789012345678901234567890" as Address,
    campaignId: "campaign-1",
    name: "Campaign 1",
    interactionTypeKey: "referral",
    referrer: {
        payoutType: "fixed",
        amount: { amount: 10, eurAmount: 1, usdAmount: 1.2, gbpAmount: 0.9 },
    },
    conditions: [],
};

// Nothing may go through the client any more: a call to it fails the test.
const client = {
    request: vi.fn().mockRejectedValue(new Error("no RPC expected")),
} as unknown as FrakClient;

describe("getMerchantInformation", () => {
    beforeEach(() => {
        clearAllCache();
        resolveMerchantId.mockResolvedValue("merchant-1");
        getConfig.mockReturnValue({ isResolved: true, name: "Test Merchant" });
        getMerchantRewards.mockResolvedValue([REWARD]);
    });

    it("builds the merchant information without asking the iframe", async () => {
        const result = await getMerchantInformation(client);

        expect(result).toEqual({
            id: "merchant-1",
            onChainMetadata: {
                name: "Test Merchant",
                domain: window.location.host,
            },
            rewards: [REWARD],
        });
        expect(getMerchantRewards).toHaveBeenCalledWith("merchant-1");
        expect(client.request).not.toHaveBeenCalled();
    });

    it("falls back to an empty name", async () => {
        getConfig.mockReturnValue({ isResolved: true });

        const result = await getMerchantInformation(client);

        expect(result.onChainMetadata.name).toBe("");
    });

    it("takes the name from the backend answer before setup merged the config", async () => {
        getConfig.mockReturnValue({ isResolved: false, merchantId: "" });
        resolve.mockResolvedValue({ sdkConfig: { name: "Backend Merchant" } });

        const result = await getMerchantInformation(client);

        expect(result.onChainMetadata.name).toBe("Backend Merchant");
    });

    it("requests the rewards without waiting for /resolve", async () => {
        getConfig.mockReturnValue({ isResolved: false, merchantId: "" });
        let answer: (value: unknown) => void = () => {};
        resolve.mockReturnValue(
            new Promise((done) => {
                answer = done;
            })
        );

        const pending = getMerchantInformation(client);
        await vi.waitFor(() =>
            expect(getMerchantRewards).toHaveBeenCalledWith("merchant-1")
        );

        answer({ sdkConfig: { name: "Backend Merchant" } });
        expect((await pending).onChainMetadata.name).toBe("Backend Merchant");
    });

    it("rejects with a config error when there is no merchant", async () => {
        resolveMerchantId.mockResolvedValue(undefined);

        await expect(getMerchantInformation(client)).rejects.toThrow(
            "The current merchant doesn't exist within the Frak ecosystem"
        );
        expect(getMerchantRewards).not.toHaveBeenCalled();
    });

    it("caches the result for the requested time", async () => {
        await getMerchantInformation(client);
        await getMerchantInformation(client);

        expect(getMerchantRewards).toHaveBeenCalledTimes(1);
    });

    it("propagates a rewards failure", async () => {
        getMerchantRewards.mockRejectedValue(new Error("backend down"));

        await expect(getMerchantInformation(client)).rejects.toThrow(
            "backend down"
        );
    });
});
