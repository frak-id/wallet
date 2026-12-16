import type { SQL } from "drizzle-orm";
import type { Address } from "viem";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalculatedReward } from "../domain/campaign";
import { FRAK_REFERRAL_IDENTITY_GROUP_ID } from "../domain/referral-code/constants";
import type { AssetLogInsert } from "../domain/rewards/db/schema";
import type { CreateAssetLogParams } from "../domain/rewards/types";
import { BatchRewardOrchestrator } from "./BatchRewardOrchestrator";
import type { PlannedBoost } from "./promotion";

const { txInsert, txUpdate, lockedRow } = vi.hoisted(() => ({
    txInsert: vi.fn(),
    txUpdate: vi.fn(),
    lockedRow: {
        id: "interaction-1",
        cancelledAt: null,
        payload: {} as unknown,
    },
}));

vi.mock("../infrastructure/persistence/postgres", () => {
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
        update: () => ({
            set: () => ({
                where: async (condition: SQL) => txUpdate(condition),
            }),
        }),
    };
    return {
        db: {
            transaction: async (fn: (t: typeof tx) => Promise<unknown>) =>
                fn(tx),
            update: tx.update,
        },
        withAdvisoryLock: async (_name: string, task: () => Promise<unknown>) =>
            task(),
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

const boost = (over: Partial<PlannedBoost>): PlannedBoost => ({
    identityGroupId: USER,
    merchantId: "frak",
    campaignRuleId: null,
    promotionId: "promo-1",
    assetType: "token",
    amount: 5,
    tokenAddress: TOKEN,
    recipientType: "referee",
    interactionLogId: "interaction-1",
    ...over,
});

function makeOrchestrator(opts: {
    rewards: CalculatedReward[];
    referrer: string | null;
    trigger?: string;
    bonusAlreadyClaimed?: boolean;
    referralLinkId?: string | null;
    chain?: { identityGroupId: string; depth: number }[];
    boosts?: PlannedBoost[];
    reserved?: PlannedBoost[];
    payload?: unknown;
    /** The payload the row lock reads; the evaluated one unless another writer changed it meanwhile. */
    lockedPayload?: unknown;
    /** The order's stored subscription state, read under the row lock. */
    order?: { subscription: unknown; orderedAt: Date | null; createdAt: Date };
    hasPlan?: boolean;
    syncDeferred?: boolean;
}) {
    const assetLogRepository = {
        hasLiveWelcomeBonus: vi
            .fn()
            .mockResolvedValue(opts.bonusAlreadyClaimed ?? false),
        buildInserts: (params: CreateAssetLogParams[]) =>
            params.map((p) => ({
                identityGroupId: p.identityGroupId,
                campaignRuleId: p.campaignRuleId,
                promotionId: p.promotionId ?? null,
                recipientType: p.recipientType,
                amount: p.amount.toString(),
                held: p.held,
                planStep: p.planStep,
            })),
    };
    const planOrchestrator = {
        hasPlan: vi.fn().mockResolvedValue(opts.hasPlan ?? false),
        syncPlan: vi.fn().mockResolvedValue({
            deferred: opts.syncDeferred ?? false,
        }),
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
    const promotionOrchestrator = {
        planBoosts: vi.fn().mockResolvedValue(opts.boosts ?? []),
        reserve: vi.fn().mockResolvedValue(opts.reserved ?? opts.boosts ?? []),
    };

    const interactionLogRepository = {
        findUnprocessedForRewards: vi
            .fn()
            .mockResolvedValue([
                { ...purchase, payload: opts.payload ?? purchase.payload },
            ]),
        markProcessedForGroup: vi.fn().mockResolvedValue(true),
        setPurchaseSubscription: vi.fn().mockResolvedValue(true),
    };
    const purchaseRepository = {
        findSubscriptionState: vi.fn().mockResolvedValue(opts.order ?? null),
    };
    lockedRow.payload = opts.lockedPayload ?? opts.payload ?? purchase.payload;

    const orchestrator = new BatchRewardOrchestrator(
        interactionLogRepository as never,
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
        campaignRuleRepository as never,
        promotionOrchestrator as never,
        planOrchestrator as never,
        purchaseRepository as never
    );

    return {
        orchestrator,
        purchaseRepository,
        interactionLogRepository,
        assetLogRepository,
        campaignRuleRepository,
        evaluateRules,
        getReferralChain,
        promotionOrchestrator,
        planOrchestrator,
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
            [{ amount: 10 }]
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

describe("BatchRewardOrchestrator promotion boosts", () => {
    beforeEach(() => {
        txInsert.mockImplementation(async (rows: AssetLogInsert[]) => rows);
        txUpdate.mockResolvedValue(undefined);
    });

    it("inserts the reserved boosts next to the brand rewards", async () => {
        const planned = boost({});
        const { orchestrator, promotionOrchestrator, campaignRuleRepository } =
            makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                boosts: [planned],
            });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(promotionOrchestrator.planBoosts).toHaveBeenCalledWith(
            expect.objectContaining({
                merchantId: MERCHANT,
                at: purchase.createdAt,
                interactionLogId: purchase.id,
            })
        );
        expect(promotionOrchestrator.reserve).toHaveBeenCalledWith(
            [planned],
            expect.anything()
        );
        expect(txInsert).toHaveBeenCalledWith([
            expect.objectContaining({ campaignRuleId: CAMPAIGN }),
            expect.objectContaining({ promotionId: "promo-1" }),
        ]);
        expect(result.rewardsCreated).toBe(1);
        expect(result.boostsCreated).toBe(1);
        expect(campaignRuleRepository.restoreBudget).not.toHaveBeenCalled();
    });

    it("drops a boost the promotion budget cannot cover", async () => {
        const { orchestrator } = makeOrchestrator({
            rewards: [refereeReward],
            referrer: null,
            boosts: [boost({})],
            reserved: [],
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(txInsert).toHaveBeenCalledWith([
            expect.objectContaining({ campaignRuleId: CAMPAIGN }),
        ]);
        expect(result.boostsCreated).toBe(0);
    });

    it("plans no boost when no brand reward is created", async () => {
        const { orchestrator, promotionOrchestrator } = makeOrchestrator({
            rewards: [],
            referrer: null,
        });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(promotionOrchestrator.planBoosts).not.toHaveBeenCalled();
        expect(txInsert).not.toHaveBeenCalled();
    });
});

describe("BatchRewardOrchestrator subscription interactions", () => {
    beforeEach(() => {
        txInsert.mockImplementation(async (rows: AssetLogInsert[]) => rows);
        txUpdate.mockReset();
        txUpdate.mockResolvedValue(undefined);
    });

    const resolvedPayload = (kind: "checkout" | "renewal", counted = true) => ({
        subscription: {
            state: "resolved",
            kind,
            cyclesCovered: 1,
            merchandiseAmount: 30,
            counted,
            providerSubscriptionIds: ["sub-1"],
        },
    });

    const planReward = (step: number, over: Partial<CalculatedReward> = {}) =>
        reward({ planStep: step, held: true, ...over });

    it("defers an interaction whose subscription is still pending", async () => {
        const { orchestrator, evaluateRules, planOrchestrator } =
            makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: { subscription: { state: "pending" } },
            });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result).toMatchObject({ deferredCount: 1, processedCount: 0 });
        expect(evaluateRules).not.toHaveBeenCalled();
        expect(planOrchestrator.syncPlan).not.toHaveBeenCalled();
    });

    it("moves the plan forward on a renewal instead of evaluating it", async () => {
        const {
            orchestrator,
            evaluateRules,
            planOrchestrator,
            interactionLogRepository,
        } = makeOrchestrator({
            rewards: [refereeReward],
            referrer: null,
            payload: resolvedPayload("renewal"),
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result).toMatchObject({ processedCount: 1, rewardsCreated: 0 });
        expect(planOrchestrator.syncPlan).toHaveBeenCalledWith(MERCHANT, USER);
        expect(evaluateRules).not.toHaveBeenCalled();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).toHaveBeenCalledOnce();
    });

    it("only closes a renewal still in the group the plan was synced for", async () => {
        const { orchestrator, interactionLogRepository } = makeOrchestrator({
            rewards: [],
            referrer: null,
            payload: resolvedPayload("renewal"),
        });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(
            interactionLogRepository.markProcessedForGroup
        ).toHaveBeenCalledWith("interaction-1", USER);
    });

    it("leaves a renewal unprocessed while a step cannot be priced", async () => {
        const { orchestrator, interactionLogRepository } = makeOrchestrator({
            rewards: [],
            referrer: null,
            payload: resolvedPayload("renewal"),
            syncDeferred: true,
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result).toMatchObject({ deferredCount: 1, processedCount: 0 });
        expect(
            interactionLogRepository.markProcessedForGroup
        ).not.toHaveBeenCalled();
    });

    it("counts the checkout of a resubscriber as a cycle, without evaluating", async () => {
        const { orchestrator, evaluateRules, planOrchestrator } =
            makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: resolvedPayload("checkout"),
                hasPlan: true,
            });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(planOrchestrator.hasPlan).toHaveBeenCalledWith(MERCHANT, USER);
        expect(planOrchestrator.syncPlan).toHaveBeenCalledWith(MERCHANT, USER);
        expect(evaluateRules).not.toHaveBeenCalled();
    });

    it("syncs, without evaluating, a plan's anchor checkout reopened by an identity merge", async () => {
        const {
            orchestrator,
            evaluateRules,
            planOrchestrator,
            interactionLogRepository,
        } = makeOrchestrator({
            rewards: [planReward(1), planReward(2)],
            referrer: null,
            payload: resolvedPayload("checkout"),
            hasPlan: true,
        });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result).toMatchObject({ processedCount: 1, rewardsCreated: 0 });
        expect(planOrchestrator.syncPlan).toHaveBeenCalledOnce();
        expect(planOrchestrator.syncPlan).toHaveBeenCalledWith(MERCHANT, USER);
        expect(evaluateRules).not.toHaveBeenCalled();
        expect(txInsert).not.toHaveBeenCalled();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).toHaveBeenCalledOnce();
    });

    it("evaluates the first checkout of a subscriber and opens the plan", async () => {
        const { orchestrator, evaluateRules, planOrchestrator } =
            makeOrchestrator({
                rewards: [planReward(1), planReward(2)],
                referrer: null,
                payload: resolvedPayload("checkout"),
            });

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(evaluateRules).toHaveBeenCalledOnce();
        expect(result.rewardsCreated).toBe(2);
        expect(txInsert).toHaveBeenCalledWith([
            expect.objectContaining({ planStep: 1, held: true }),
            expect.objectContaining({ planStep: 2, held: true }),
        ]);
        expect(planOrchestrator.syncPlan).toHaveBeenCalledWith(MERCHANT, USER, {
            notifyUnlocks: false,
        });
    });

    describe("an order whose subscription state moves during the evaluation", () => {
        const orderedAt = new Date("2026-11-20T08:00:00Z");
        const stored = (subscription: unknown) => ({
            subscription,
            orderedAt,
            createdAt: new Date("2026-11-20T08:05:00Z"),
        });
        const pendingOrder = stored({
            state: "pending",
            attempts: 0,
            nextAttemptAt: null,
            candidate: "selling_plan",
        });

        it("leaves a plain purchase unpaid and waiting once its order got a subscription signal", async () => {
            const made = makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: { orderId: "order-1" },
                order: pendingOrder,
            });

            const result = await made.orchestrator.processPendingInteractions({
                limit: 10,
            });

            expect(result).toMatchObject({
                deferredCount: 1,
                processedCount: 0,
                rewardsCreated: 0,
            });
            expect(txInsert).not.toHaveBeenCalled();
            expect(txUpdate).not.toHaveBeenCalled();
            expect(
                made.purchaseRepository.findSubscriptionState
            ).toHaveBeenCalledWith(
                { merchantId: MERCHANT, externalId: "order-1" },
                expect.anything()
            );
            expect(
                made.interactionLogRepository.setPurchaseSubscription
            ).toHaveBeenCalledWith(
                "interaction-1",
                { state: "pending" },
                expect.objectContaining({ close: false, orderedAt })
            );
            expect(
                made.campaignRuleRepository.restoreBudget
            ).toHaveBeenCalledWith(CAMPAIGN, [{ amount: 5 }]);
        });

        it("leaves it unpaid when another writer put a subscription block on it meanwhile", async () => {
            const made = makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: { orderId: "order-1" },
                lockedPayload: {
                    orderId: "order-1",
                    subscription: { state: "pending" },
                },
            });

            const result = await made.orchestrator.processPendingInteractions({
                limit: 10,
            });

            expect(result).toMatchObject({
                deferredCount: 1,
                processedCount: 0,
            });
            expect(txInsert).not.toHaveBeenCalled();
            expect(txUpdate).not.toHaveBeenCalled();
            expect(
                made.interactionLogRepository.setPurchaseSubscription
            ).not.toHaveBeenCalled();
        });

        it("closes a plain purchase with no reward when its order was given up as a possible renewal", async () => {
            const made = makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: { orderId: "order-1" },
                order: stored({
                    state: "unresolved",
                    attempts: 3,
                    nextAttemptAt: null,
                    candidate: "possible_renewal",
                }),
            });

            await made.orchestrator.processPendingInteractions({ limit: 10 });

            expect(txInsert).not.toHaveBeenCalled();
            expect(
                made.interactionLogRepository.setPurchaseSubscription
            ).toHaveBeenCalledWith(
                "interaction-1",
                null,
                expect.objectContaining({ close: true })
            );
        });

        it.each([
            { name: "no purchase row", order: undefined },
            { name: "no subscription", order: stored(null) },
            {
                name: "a plain answer",
                order: stored({
                    state: "resolved",
                    attempts: 0,
                    nextAttemptAt: null,
                    kind: "none",
                }),
            },
            {
                name: "a given-up selling plan",
                order: stored({
                    state: "unresolved",
                    attempts: 3,
                    nextAttemptAt: null,
                    candidate: "selling_plan",
                }),
            },
        ])("pays a plain purchase whose order has $name", async ({ order }) => {
            const made = makeOrchestrator({
                rewards: [refereeReward],
                referrer: null,
                payload: { orderId: "order-1" },
                order,
            });

            const result = await made.orchestrator.processPendingInteractions({
                limit: 10,
            });

            expect(result).toMatchObject({
                processedCount: 1,
                rewardsCreated: 1,
            });
            expect(
                made.interactionLogRepository.setPurchaseSubscription
            ).not.toHaveBeenCalled();
        });

        it("pays a checkout whose order still reads the answer it was evaluated with", async () => {
            const made = makeOrchestrator({
                rewards: [planReward(1)],
                referrer: null,
                payload: resolvedPayload("checkout"),
                order: stored({
                    state: "resolved",
                    attempts: 1,
                    nextAttemptAt: null,
                    kind: "checkout",
                    providerSubscriptionIds: ["sub-1"],
                    chargeIds: ["charge-1"],
                    cyclesCovered: 1,
                    merchandiseAmount: 30,
                }),
            });

            const result = await made.orchestrator.processPendingInteractions({
                limit: 10,
            });

            expect(result.rewardsCreated).toBe(1);
            expect(
                made.interactionLogRepository.setPurchaseSubscription
            ).not.toHaveBeenCalled();
        });
    });

    it("leaves the checkout to the cron when its first release is deferred", async () => {
        const { orchestrator, interactionLogRepository } = makeOrchestrator({
            rewards: [planReward(1)],
            referrer: null,
            payload: resolvedPayload("checkout"),
            syncDeferred: true,
        });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(txUpdate).not.toHaveBeenCalled();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).not.toHaveBeenCalled();
    });

    it("leaves the checkout to the cron when its first release fails", async () => {
        const { orchestrator, planOrchestrator, interactionLogRepository } =
            makeOrchestrator({
                rewards: [planReward(1)],
                referrer: null,
                payload: resolvedPayload("checkout"),
            });
        planOrchestrator.syncPlan.mockRejectedValue(new Error("boom"));

        const result = await orchestrator.processPendingInteractions({
            limit: 10,
        });

        expect(result.rewardsCreated).toBe(1);
        expect(txUpdate).not.toHaveBeenCalled();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).not.toHaveBeenCalled();
    });

    it("closes the checkout only after its first step was released", async () => {
        const { orchestrator, planOrchestrator, interactionLogRepository } =
            makeOrchestrator({
                rewards: [planReward(1)],
                referrer: null,
                payload: resolvedPayload("checkout"),
            });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(txUpdate).not.toHaveBeenCalled();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).toHaveBeenCalledWith("interaction-1", USER);
        expect(
            planOrchestrator.syncPlan.mock.invocationCallOrder[0]
        ).toBeLessThan(
            interactionLogRepository.markProcessedForGroup.mock
                .invocationCallOrder[0] ?? 0
        );
    });

    it("closes a checkout that opens no plan in the transaction that pays it", async () => {
        const { orchestrator, interactionLogRepository } = makeOrchestrator({
            rewards: [],
            referrer: null,
            payload: resolvedPayload("checkout"),
        });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(txUpdate).toHaveBeenCalledOnce();
        expect(
            interactionLogRepository.markProcessedForGroup
        ).not.toHaveBeenCalled();
    });

    it("evaluates a checkout that earned nothing like a plain purchase", async () => {
        const { orchestrator, evaluateRules } = makeOrchestrator({
            rewards: [],
            referrer: null,
            payload: resolvedPayload("checkout", false),
        });

        await orchestrator.processPendingInteractions({ limit: 10 });

        expect(evaluateRules).toHaveBeenCalledOnce();
    });

    it("drops the Frak share of a plan instead of redirecting it", async () => {
        const { orchestrator, evaluateRules, assetLogRepository } =
            makeOrchestrator({
                rewards: [],
                referrer: FRAK_REFERRAL_IDENTITY_GROUP_ID,
                payload: resolvedPayload("checkout"),
            });
        await orchestrator.processPendingInteractions({ limit: 10 });
        const { filterRewards } = evaluateRules.mock.calls[0][0];
        const refereeStep = planReward(1);

        expect(
            await filterRewards([
                refereeStep,
                planReward(1, {
                    recipient: "referrer",
                    recipientIdentityGroupId: FRAK_REFERRAL_IDENTITY_GROUP_ID,
                }),
            ])
        ).toEqual([refereeStep]);
        expect(assetLogRepository.hasLiveWelcomeBonus).not.toHaveBeenCalled();
    });
});
