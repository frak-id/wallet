import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setEnvironment } from "../config/environment";
import { sdkConfigStore } from "../config/sdkConfigStore";
import type { MerchantReward } from "../types";
import { clearAllCache } from "../utils/cache";
import { getMerchantRewards } from "./getMerchantRewards";

const MERCHANT_ID = "merchant-1";
const STORAGE_KEY = `frak-rewards:${MERCHANT_ID}`;

const REWARDS: MerchantReward[] = [
    {
        campaignId: "c1",
        name: "Campaign 1",
        interactionTypeKey: "purchase",
        conditions: [],
        referrer: {
            payoutType: "fixed",
            amount: { amount: 10, eurAmount: 10, usdAmount: 11, gbpAmount: 9 },
        },
    },
];

function rewardsResponse(rewards: unknown = REWARDS, ok = true) {
    return { ok, status: ok ? 200 : 500, json: async () => ({ rewards }) };
}

describe("getMerchantRewards", () => {
    let fetchSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        clearAllCache();
        sessionStorage.clear();
        fetchSpy = vi.fn().mockResolvedValue(rewardsResponse());
        vi.stubGlobal("fetch", fetchSpy);
        setEnvironment("prod");
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("reads the rewards from the backend without credentials", async () => {
        const rewards = await getMerchantRewards(MERCHANT_ID);

        expect(rewards).toEqual(REWARDS);
        expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(
            "https://backend.frak.id/user/merchant/estimated-rewards?merchantId=merchant-1"
        );
    });

    it("makes no second request within the TTL", async () => {
        await getMerchantRewards(MERCHANT_ID);
        await getMerchantRewards(MERCHANT_ID);

        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("shares one request between concurrent callers", async () => {
        await Promise.all([
            getMerchantRewards(MERCHANT_ID),
            getMerchantRewards(MERCHANT_ID),
        ]);

        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("makes no request when sessionStorage holds a fresh entry", async () => {
        sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ rewards: REWARDS, fetchedAt: Date.now() - 1000 })
        );

        const rewards = await getMerchantRewards(MERCHANT_ID);

        expect(rewards).toEqual(REWARDS);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("fetches again when the sessionStorage entry is older than 5 minutes", async () => {
        sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ rewards: [], fetchedAt: Date.now() - 6 * 60_000 })
        );

        const rewards = await getMerchantRewards(MERCHANT_ID);

        expect(rewards).toEqual(REWARDS);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("writes the fetched entry to sessionStorage", async () => {
        await getMerchantRewards(MERCHANT_ID);

        const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
        expect(stored.rewards).toEqual(REWARDS);
        expect(stored.fetchedAt).toBeTypeOf("number");
    });

    it("does not cache a failure, in memory or in sessionStorage", async () => {
        vi.useFakeTimers();
        fetchSpy.mockResolvedValueOnce(rewardsResponse(undefined, false));

        await expect(getMerchantRewards(MERCHANT_ID)).rejects.toThrow();
        expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();

        // Past withCache's one-second back-off the next call retries.
        await vi.advanceTimersByTimeAsync(1_100);
        await expect(getMerchantRewards(MERCHANT_ID)).resolves.toEqual(REWARDS);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it("rejects a response without a rewards list and caches nothing", async () => {
        fetchSpy.mockResolvedValueOnce(rewardsResponse("nope"));

        await expect(getMerchantRewards(MERCHANT_ID)).rejects.toThrow(
            "malformed"
        );
        expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it("keeps one entry per merchant", async () => {
        await getMerchantRewards("merchant-a");
        await getMerchantRewards("merchant-b");

        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it("defaults to the merchant the SDK already resolved", async () => {
        sdkConfigStore.setConfig({
            isResolved: true,
            merchantId: "resolved-1",
        });

        await getMerchantRewards();

        expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining("merchantId=resolved-1")
        );
        sdkConfigStore.clearCache();
        sdkConfigStore.reset();
    });
});
