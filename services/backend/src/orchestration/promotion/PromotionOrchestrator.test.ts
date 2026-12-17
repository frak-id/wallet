import type { Address } from "viem";
import { describe, expect, it, vi } from "vitest";
import { FRAK_MERCHANT_ID } from "../../domain/merchant/constants";
import type { PromotionSelect } from "../../domain/promotion";
import type { PolicyReward } from "../reward";
import { PromotionOrchestrator } from "./PromotionOrchestrator";

const BRAND = "brand-1";
const EURE = "0x00000000000000000000000000000000000000e0" as Address;
const USDC = "0x00000000000000000000000000000000000000d0" as Address;
const DURING = new Date("2026-12-15T12:00:00Z");

const promotion = (over: Partial<PromotionSelect> = {}): PromotionSelect => ({
    id: "promo-1",
    code: "CHRISTMAS_26",
    name: "Christmas",
    multiplier: 2,
    recipients: ["referrer", "referee", "welcome_bonus"],
    merchantIds: null,
    startsAt: new Date("2026-12-10T00:00:00Z"),
    endsAt: new Date("2026-12-24T00:00:00Z"),
    budget: 1000,
    budgetUsed: 0,
    disabledAt: null,
    createdBy: null,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...over,
});

const reward = (over: Partial<PolicyReward> = {}): PolicyReward => ({
    recipient: "referee",
    recipientIdentityGroupId: "user-1",
    type: "token",
    amount: 5,
    token: EURE,
    campaignRuleId: "campaign-1",
    lockupSeconds: 3600,
    expirationDays: 30,
    ...over,
});

function makeOrchestrator(opts: {
    promotions?: PromotionSelect[];
    explorerListed?: boolean;
    explorerHidden?: boolean;
    frakToken?: Address | null;
    frakBank?: boolean;
    prices?: Record<string, number>;
    consumed?: boolean[];
}) {
    const consumed = [...(opts.consumed ?? [])];
    const promotions = {
        findLive: vi.fn().mockResolvedValue(opts.promotions ?? [promotion()]),
        consume: vi.fn(async () => consumed.shift() ?? true),
    };
    const merchants = {
        findById: vi.fn().mockResolvedValue({
            explorerEnabledAt: opts.explorerListed === false ? null : DURING,
            explorerHiddenAt: opts.explorerHidden ? DURING : null,
        }),
        getBankAddresses: vi
            .fn()
            .mockResolvedValue(
                new Map(
                    opts.frakBank === false ? [] : [[FRAK_MERCHANT_ID, EURE]]
                )
            ),
        getDefaultRewardToken: vi
            .fn()
            .mockResolvedValue(
                opts.frakToken === undefined ? EURE : opts.frakToken
            ),
    };
    const pricing = {
        getTokenPrice: vi.fn(async ({ token }: { token: Address }) => {
            const eur = opts.prices?.[token];
            return eur === undefined ? undefined : { eur, usd: eur, gbp: eur };
        }),
    };
    const estimatedRewards = { getEstimatedRewards: vi.fn() };
    const orchestrator = new PromotionOrchestrator(
        promotions as never,
        merchants as never,
        pricing as never,
        estimatedRewards as never
    );
    return { orchestrator, promotions, merchants, estimatedRewards };
}

const plan = (
    orchestrator: PromotionOrchestrator,
    rewards: PolicyReward[],
    merchantId = BRAND
) =>
    orchestrator.planBoosts({
        merchantId,
        rewards,
        at: DURING,
        interactionLogId: "interaction-1",
        referralLinkId: "link-1",
        merchantDefaultToken: EURE,
    });

describe("PromotionOrchestrator.forMerchant", () => {
    it("never boosts the Frak merchant itself", async () => {
        const { orchestrator, promotions } = makeOrchestrator({});
        expect(
            await orchestrator.forMerchant(FRAK_MERCHANT_ID, DURING)
        ).toBeNull();
        expect(promotions.findLive).not.toHaveBeenCalled();
    });

    it("reads the explorer listing only for an all-brands promotion", async () => {
        const { orchestrator, merchants } = makeOrchestrator({
            promotions: [promotion({ merchantIds: [BRAND] })],
        });
        expect((await orchestrator.forMerchant(BRAND, DURING))?.id).toBe(
            "promo-1"
        );
        expect(merchants.findById).not.toHaveBeenCalled();
    });

    it("skips a brand missing from the explorer", async () => {
        const { orchestrator } = makeOrchestrator({ explorerListed: false });
        expect(await orchestrator.forMerchant(BRAND, DURING)).toBeNull();
    });

    it("skips a brand an admin hid from the explorer", async () => {
        const { orchestrator } = makeOrchestrator({ explorerHidden: true });
        expect(await orchestrator.forMerchant(BRAND, DURING)).toBeNull();
    });
});

describe("PromotionOrchestrator.planBoosts", () => {
    it("adds the extra share, paid by the Frak merchant", async () => {
        const { orchestrator } = makeOrchestrator({});
        const [boost] = await plan(orchestrator, [reward()]);
        expect(boost).toMatchObject({
            identityGroupId: "user-1",
            merchantId: FRAK_MERCHANT_ID,
            campaignRuleId: null,
            promotionId: "promo-1",
            amount: 5,
            tokenAddress: EURE,
            recipientType: "referee",
            interactionLogId: "interaction-1",
            referralLinkId: "link-1",
            lockupSeconds: 3600,
            expirationDays: 30,
        });
    });

    it("converts a brand token into the Frak token at the euro price", async () => {
        const { orchestrator } = makeOrchestrator({
            promotions: [promotion({ multiplier: 1.5 })],
            prices: { [USDC]: 0.9, [EURE]: 1 },
        });
        const [boost] = await plan(orchestrator, [
            reward({ token: USDC, amount: 10 }),
        ]);
        expect(boost?.amount).toBe(4.5);
        expect(boost?.tokenAddress).toBe(EURE);
    });

    it("skips a boost it cannot price", async () => {
        const { orchestrator } = makeOrchestrator({ prices: {} });
        expect(await plan(orchestrator, [reward({ token: USDC })])).toEqual([]);
    });

    it("boosts only the recipients the promotion names", async () => {
        const { orchestrator } = makeOrchestrator({
            promotions: [promotion({ recipients: ["welcome_bonus"] })],
        });
        const boosts = await plan(orchestrator, [
            reward(),
            reward({ recipient: "welcome_bonus", amount: 2 }),
        ]);
        expect(boosts.map((b) => b.recipientType)).toEqual(["welcome_bonus"]);
    });

    it("never boosts a held reward", async () => {
        const { orchestrator } = makeOrchestrator({});
        expect(await plan(orchestrator, [reward({ held: true })])).toEqual([]);
    });

    it("plans nothing without a Frak reward token", async () => {
        const { orchestrator } = makeOrchestrator({ frakToken: null });
        expect(await plan(orchestrator, [reward()])).toEqual([]);
    });

    it("plans nothing while the Frak merchant has no bank to pay from", async () => {
        const { orchestrator } = makeOrchestrator({ frakBank: false });
        expect(await plan(orchestrator, [reward()])).toEqual([]);
    });
});

describe("PromotionOrchestrator.reserve", () => {
    it("keeps only the boosts the budget accepted", async () => {
        const { orchestrator, promotions } = makeOrchestrator({
            consumed: [true, false],
        });
        const boosts = await plan(orchestrator, [
            reward(),
            reward({ recipient: "referrer", recipientIdentityGroupId: "ref" }),
        ]);
        const tx = {} as never;

        const reserved = await orchestrator.reserve(boosts, tx);

        expect(reserved).toEqual([boosts[0]]);
        expect(promotions.consume).toHaveBeenNthCalledWith(1, "promo-1", 5, tx);
    });
});

describe("PromotionOrchestrator.getEstimatedRewards", () => {
    it("returns the brand rewards untouched without a promotion", async () => {
        const { orchestrator, estimatedRewards } = makeOrchestrator({
            promotions: [],
        });
        const result = { rewards: [] };
        estimatedRewards.getEstimatedRewards.mockResolvedValue(result);
        expect(await orchestrator.getEstimatedRewards(BRAND)).toBe(result);
    });

    it("boosts every campaign of a promoted brand", async () => {
        const { orchestrator, estimatedRewards } = makeOrchestrator({
            promotions: [
                promotion({
                    startsAt: new Date(0),
                    endsAt: new Date(Date.now() + 60_000),
                }),
            ],
        });
        const referee = {
            payoutType: "fixed" as const,
            amount: { amount: 3, eurAmount: 3, usdAmount: 3, gbpAmount: 3 },
        };
        estimatedRewards.getEstimatedRewards.mockResolvedValue({
            rewards: [
                {
                    campaignId: "campaign-1",
                    name: "Purchase",
                    interactionTypeKey: "purchase",
                    referee,
                    conditions: [],
                },
            ],
        });

        const { rewards } = await orchestrator.getEstimatedRewards(BRAND);

        expect(rewards[0]?.referee).toMatchObject({ amount: { amount: 6 } });
        expect(rewards[0]?.promotion?.regular.referee).toEqual(referee);
    });
});
