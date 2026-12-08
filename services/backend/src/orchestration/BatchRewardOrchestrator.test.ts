import type { Address } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalculatedReward } from "../domain/campaign";
import { FRAK_REFERRAL_IDENTITY_GROUP_ID } from "../domain/referral-code/constants";
import type { AssetLogInsert } from "../domain/rewards/db/schema";
import type { CreateAssetLogParams } from "../domain/rewards/types";
import { BatchRewardOrchestrator } from "./BatchRewardOrchestrator";

const { txInsert, txUpdate } = vi.hoisted(() => ({
    txInsert: vi.fn(),
    txUpdate: vi.fn(),
}));

vi.mock("../infrastructure/persistence/postgres", () => {
    const lockedRow = { id: "interaction-1", cancelledAt: null };
    const tx = {
        select: () => ({
            from: () => ({
                where: () => ({
                    for: () => ({ limit: async () => [lockedRow] }),
                }),
            }),
        }),
        insert: () => ({
            values: (rows: AssetLogInsert[]) => ({
                returning: async () => txInsert(rows),
            }),
        }),
        update: () => ({ set: () => ({ where: async () => txUpdate() }) }),
    };
    return {
        db: {
            transaction: async (fn: (t: typeof tx) => Promise<unknown>) =>
                fn(tx),
        },
    };
});

const USER = "user-group";
const MERCHANT = "merchant-1";
const CAMPAIGN = "campaign-1";
const TOKEN = "0x0000000000000000000000000000000000000001" as Address;

const reward = (over: Partial<CalculatedReward>): CalculatedReward => ({
    recipient: "referee",
    recipientIdentityGroupId: USER,
    type: "token",
    amount: 5,
    token: TOKEN,
    campaignRuleId: CAMPAIGN,
    ...over,
});

const refereeReward = reward({});
const frakReferrerReward = reward({
    recipient: "referrer",
    recipientIdentityGroupId: FRAK_REFERRAL_IDENTITY_GROUP_ID,
});

const purchase = {
    id: "interaction-1",
    type: "purchase" as const,
    identityGroupId: USER,
    merchantId: MERCHANT,
    externalEventId: "order-1",
    payload: {},
    processedAt: null,
    cancelledAt: null,
    createdAt: new Date(),
};

function makeOrchestrator(opts: {
    rewards: CalculatedReward[];
    referrer: string | null;
    trigger?: string;
    bonusAlreadyClaimed?: boolean;
    referralLinkId?: string | null;
    chain?: { identityGroupId: string; depth: number }[];
}) {
    const assetLogRepository = {
        hasLiveWelcomeBonus: vi
            .fn()
            .mockResolvedValue(opts.bonusAlreadyClaimed ?? false),
        buildInserts: (params: CreateAssetLogParams[]) =>
            params.map((p) => ({
                identityGroupId: p.identityGroupId,
                campaignRuleId: p.campaignRuleId,
                recipientType: p.recipientType,
                amount: p.amount.toString(),
                held: p.held,
            })),
    };
    const campaignRuleRepository = { restoreBudget: vi.fn() };
    const getReferralChain = vi.fn().mockResolvedValue(opts.chain ?? []);
    const evaluateRules = vi.fn().mockResolvedValue({
        rewards: opts.rewards,
        budgetExceeded: false,
        skippedCampaigns: [],
        scopeMatchedNoItemCampaigns: [],
        errors: [],
        deferForUnpriceableReward: false,
    });

    const orchestrator = new BatchRewardOrchestrator(
        {
            findUnprocessedForRewards: vi.fn().mockResolvedValue([purchase]),
        } as never,
        assetLogRepository as never,
        { evaluateRules } as never,
        { getReferralChain } as never,
        { getWalletForGroup: vi.fn().mockResolvedValue(null) } as never,
        {
            build: vi.fn().mockResolvedValue({
                trigger: opts.trigger ?? "purchase",
                context: {
                    attribution: { referrerIdentityGroupId: opts.referrer },
                    user: { identityGroupId: USER, walletAddress: null },
                },
                referralLinkId:
                    opts.referralLinkId === undefined
                        ? "link-1"
                        : opts.referralLinkId,
            }),
        } as never,
        { getDefaultRewardToken: vi.fn().mockResolvedValue(TOKEN) } as never,
        campaignRuleRepository as never
    );

    return {
        orchestrator,
        assetLogRepository,
        campaignRuleRepository,
        evaluateRules,
        getReferralChain,
    };
}

describe("BatchRewardOrchestrator Frak referral policy", () => {
    beforeEach(() => {
        txInsert.mockImplementation(async (rows: AssetLogInsert[]) => rows);
        txUpdate.mockResolvedValue(undefined);
    });

    async function frakShareFilter(
        opts: Omit<Parameters<typeof makeOrchestrator>[0], "rewards">
    ) {
        const made = makeOrchestrator({ rewards: [], ...opts });
        await made.orchestrator.processPendingInteractions({ limit: 10 });
        const { filterRewards } = made.evaluateRules.mock.calls[0][0];
        return { ...made, filterRewards };
    }

    it.each([
        {
            name: "a purchase with no Frak share",
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
            trigger: "purchase",
            rewards: [refereeReward],
        },
        {
            name: "a non-Frak referrer",
            referrer: "friend",
            trigger: "purchase",
            rewards: [refereeReward, frakReferrerReward],
        },
        {
            name: "a non-purchase trigger",
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
            trigger: "referral",
            rewards: [refereeReward, frakReferrerReward],
        },
    ])(
        "skips the claim lookup for $name",
        async ({ referrer, trigger, rewards }) => {
            const { filterRewards, assetLogRepository } = await frakShareFilter(
                { referrer, trigger }
            );

            expect(await filterRewards(rewards)).toEqual([refereeReward]);
            expect(
                assetLogRepository.hasLiveWelcomeBonus
            ).not.toHaveBeenCalled();
        }
    );

    it.each([
        { claimed: false, filterKeepsFrakShare: true },
        { claimed: true, filterKeepsFrakShare: false },
    ])(
        "looks the claim up on a Frak share (bonus claimed: $claimed)",
        async ({ claimed, filterKeepsFrakShare }) => {
            const { filterRewards, assetLogRepository } = await frakShareFilter(
                {
                    referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
                    bonusAlreadyClaimed: claimed,
                }
            );

            expect(
                await filterRewards([refereeReward, frakReferrerReward])
            ).toEqual(
                filterKeepsFrakShare
                    ? [refereeReward, frakReferrerReward]
                    : [refereeReward]
            );
            expect(assetLogRepository.hasLiveWelcomeBonus).toHaveBeenCalledWith(
                USER,
                MERCHANT
            );
        }
    );

    it("pays the kept Frak share to the user as a welcome bonus", async () => {
        const { orchestrator } = makeOrchestrator({
            rewards: [refereeReward, frakReferrerReward],
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result.welcomeBonusesCreated).toBe(1);
        expect(txInsert).toHaveBeenCalledWith([
            expect.objectContaining({ recipientType: "referee" }),
            expect.objectContaining({
                recipientType: "welcome_bonus",
                identityGroupId: USER,
            }),
        ]);
    });

    it("leaves the interaction unprocessed when a concurrent claim wins", async () => {
        txInsert.mockRejectedValue(
            Object.assign(new Error("duplicate key"), { code: "23505" })
        );
        const { orchestrator, campaignRuleRepository } = makeOrchestrator({
            rewards: [refereeReward, frakReferrerReward],
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result.processedCount).toBe(0);
        expect(result.errors).toHaveLength(1);
        expect(txUpdate).not.toHaveBeenCalled();
        expect(campaignRuleRepository.restoreBudget).toHaveBeenCalledWith(
            CAMPAIGN,
            10
        );
    });
});

describe("BatchRewardOrchestrator held rewards", () => {
    beforeEach(() => {
        txInsert.mockImplementation(async (rows: AssetLogInsert[]) => rows);
        txUpdate.mockResolvedValue(undefined);
    });

    it.each([true, undefined])(
        "inserts a reward with held %s",
        async (held) => {
            const { orchestrator } = makeOrchestrator({
                rewards: [
                    reward({
                        recipient: "referrer",
                        recipientIdentityGroupId: "referrer-group",
                        held,
                    }),
                ],
                referrer: "referrer-group",
            });

            await orchestrator.processPendingInteractions({ limit: 10 });

            expect(txInsert).toHaveBeenCalledWith([
                expect.objectContaining({ held }),
            ]);
        }
    );
});

describe("BatchRewardOrchestrator referral chain", () => {
    const CHAIN_ARGS = {
        merchantId: MERCHANT,
        identityGroupId: USER,
        maxDepth: 5,
    };
    const FRAK_CHAIN = [
        { identityGroupId: FRAK_REFERRAL_IDENTITY_GROUP_ID, depth: 1 },
    ];

    beforeEach(() => {
        txInsert.mockImplementation(async (rows: AssetLogInsert[]) => rows);
        txUpdate.mockResolvedValue(undefined);
    });

    async function fetchChain(
        opts: Omit<Parameters<typeof makeOrchestrator>[0], "rewards">
    ) {
        const { orchestrator, evaluateRules } = makeOrchestrator({
            rewards: [],
            ...opts,
        });
        await orchestrator.processPendingInteractions({ limit: 10 });
        const fetcher = evaluateRules.mock.calls[0][1];
        return fetcher(CHAIN_ARGS);
    }

    it("falls back to Frak at depth 1 when the implicit referrer has an empty chain", async () => {
        const chain = await fetchChain({
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
            referralLinkId: null,
        });

        expect(chain).toEqual(FRAK_CHAIN);
    });

    it("keeps a non-empty chain untouched", async () => {
        const friendChain = [{ identityGroupId: "friend", depth: 1 }];

        const chain = await fetchChain({
            referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
            referralLinkId: null,
            chain: friendChain,
        });

        expect(chain).toEqual(friendChain);
    });

    it("keeps an empty chain when the referrer is not the implicit Frak", async () => {
        expect(
            await fetchChain({ referrer: null, referralLinkId: null })
        ).toEqual([]);
        expect(
            await fetchChain({ referrer: "friend", referralLinkId: "link-1" })
        ).toEqual([]);
    });
});
