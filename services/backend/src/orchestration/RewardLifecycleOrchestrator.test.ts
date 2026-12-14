import { describe, expect, it, vi } from "vitest";
import type { CampaignRuleRepository } from "../domain/campaign/repositories/CampaignRuleRepository";
import type { PromotionRepository } from "../domain/promotion/repositories/PromotionRepository";
import type { InteractionLogSelect } from "../domain/rewards";
import type { AssetLogRepository } from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import { RewardLifecycleOrchestrator } from "./RewardLifecycleOrchestrator";

const { track, emit } = vi.hoisted(() => ({ track: vi.fn(), emit: vi.fn() }));

vi.mock("@backend-infrastructure", () => ({
    productEvents: { track },
    eventEmitter: { emit },
    log: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
    },
}));

const buildOrchestrator = () => {
    const assetLog = {
        cancelPendingByInteractionLogs: vi.fn(),
        expirePendingPastDeadline: vi.fn(),
    } as unknown as AssetLogRepository;

    const interactionLog = {
        cancelPurchaseInteractionByExternalId: vi.fn(),
        findPurchaseByExternalId: vi.fn().mockResolvedValue(null),
        reopenPlanCheckouts: vi.fn().mockResolvedValue(1),
    } as unknown as InteractionLogRepository;

    const campaignRule = {
        restoreBudgetsBatch: vi.fn(),
    } as unknown as CampaignRuleRepository;

    const promotion = {
        restore: vi.fn(),
    } as unknown as PromotionRepository;
    const subscriptionPlan = {
        syncPlan: vi.fn().mockResolvedValue({ deferred: false }),
    };

    const orchestrator = new RewardLifecycleOrchestrator(
        assetLog,
        interactionLog,
        campaignRule,
        promotion,
        subscriptionPlan as never
    );

    return {
        orchestrator,
        assetLog,
        interactionLog,
        campaignRule,
        promotion,
        subscriptionPlan,
    };
};

const purchaseInteraction = {
    id: "interaction-1",
    merchantId: "m1",
    identityGroupId: "group-1",
    payload: {},
} as InteractionLogSelect;

describe("RewardLifecycleOrchestrator", () => {
    describe("cancelForRefund", () => {
        // The repository returns null both when no interaction exists and when
        // one exists but failed the `cancelled_at IS NULL` precondition.
        it("returns empty result when no active purchase interaction exists", async () => {
            const { orchestrator, assetLog, interactionLog, campaignRule } =
                buildOrchestrator();
            vi.mocked(
                interactionLog.cancelPurchaseInteractionByExternalId
            ).mockResolvedValue(null);

            const result = await orchestrator.cancelForRefund({
                merchantId: "m1",
                externalId: "order-42",
            });

            expect(result).toEqual({
                affectedCount: 0,
                budgetRestoredByCampaign: {},
                budgetRestoredByPromotion: {},
            });
            expect(
                interactionLog.cancelPurchaseInteractionByExternalId
            ).toHaveBeenCalledWith({
                merchantId: "m1",
                externalId: "order-42",
            });
            expect(
                assetLog.cancelPendingByInteractionLogs
            ).not.toHaveBeenCalled();
            expect(campaignRule.restoreBudgetsBatch).not.toHaveBeenCalled();
        });

        it("returns empty result when no pending rewards remained at cancel time", async () => {
            const { orchestrator, assetLog, interactionLog, campaignRule } =
                buildOrchestrator();
            vi.mocked(
                interactionLog.cancelPurchaseInteractionByExternalId
            ).mockResolvedValue(purchaseInteraction);
            vi.mocked(
                assetLog.cancelPendingByInteractionLogs
            ).mockResolvedValue([]);

            const result = await orchestrator.cancelForRefund({
                merchantId: "m1",
                externalId: "order-42",
            });

            expect(result.affectedCount).toBe(0);
            expect(
                assetLog.cancelPendingByInteractionLogs
            ).toHaveBeenCalledWith(["interaction-1"], "refund");
            expect(campaignRule.restoreBudgetsBatch).not.toHaveBeenCalled();
        });

        it("cancels pending rewards with reason 'refund' and restores budget", async () => {
            const { orchestrator, assetLog, interactionLog, campaignRule } =
                buildOrchestrator();
            vi.mocked(
                interactionLog.cancelPurchaseInteractionByExternalId
            ).mockResolvedValue(purchaseInteraction);
            vi.mocked(
                assetLog.cancelPendingByInteractionLogs
            ).mockResolvedValue([
                {
                    id: "asset-1",
                    campaignRuleId: "campaign-1",
                    promotionId: null,
                    amount: "100",
                },
                {
                    id: "asset-2",
                    campaignRuleId: "campaign-1",
                    promotionId: null,
                    amount: "25",
                },
                {
                    id: "asset-3",
                    campaignRuleId: "campaign-2",
                    promotionId: null,
                    amount: "10",
                },
            ]);
            vi.mocked(campaignRule.restoreBudgetsBatch).mockResolvedValue({
                "campaign-1": 125,
                "campaign-2": 10,
            });

            const result = await orchestrator.cancelForRefund({
                merchantId: "m1",
                externalId: "order-42",
            });

            expect(
                assetLog.cancelPendingByInteractionLogs
            ).toHaveBeenCalledWith(["interaction-1"], "refund");
            expect(campaignRule.restoreBudgetsBatch).toHaveBeenCalled();
            expect(result.affectedCount).toBe(3);
            expect(result.budgetRestoredByCampaign).toEqual({
                "campaign-1": 125,
                "campaign-2": 10,
            });
        });
    });

    describe("promotion boosts", () => {
        it("gives a refunded boost back to its promotion budget", async () => {
            const { orchestrator, assetLog, interactionLog, promotion } =
                buildOrchestrator();
            vi.mocked(
                interactionLog.cancelPurchaseInteractionByExternalId
            ).mockResolvedValue(purchaseInteraction);
            vi.mocked(
                assetLog.cancelPendingByInteractionLogs
            ).mockResolvedValue([
                {
                    id: "asset-1",
                    campaignRuleId: "campaign-1",
                    promotionId: null,
                    amount: "5",
                },
                {
                    id: "boost-1",
                    campaignRuleId: null,
                    promotionId: "promo-1",
                    amount: "5",
                },
                {
                    id: "boost-2",
                    campaignRuleId: null,
                    promotionId: "promo-1",
                    amount: "2.5",
                },
            ]);

            const result = await orchestrator.cancelForRefund({
                merchantId: "m1",
                externalId: "order-42",
            });

            expect(promotion.restore).toHaveBeenCalledWith(
                new Map([["promo-1", 7.5]])
            );
            expect(result.budgetRestoredByPromotion).toEqual({
                "promo-1": 7.5,
            });
        });

        it("leaves promotion budgets alone without boosts", async () => {
            const { orchestrator, assetLog, promotion } = buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline).mockResolvedValue([
                {
                    id: "asset-9",
                    campaignRuleId: "campaign-3",
                    promotionId: null,
                    amount: "5",
                },
            ]);

            await orchestrator.expireOverdueRewards();

            expect(promotion.restore).not.toHaveBeenCalled();
        });
    });

    describe("expireOverdueRewards", () => {
        it("returns empty result when no rewards have expired", async () => {
            const { orchestrator, assetLog, campaignRule } =
                buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline).mockResolvedValue([]);

            const result = await orchestrator.expireOverdueRewards();

            expect(result.affectedCount).toBe(0);
            expect(campaignRule.restoreBudgetsBatch).not.toHaveBeenCalled();
        });

        it("re-runs the expiry when a plan sync wins a deadlock", async () => {
            const { orchestrator, assetLog } = buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline)
                .mockRejectedValueOnce({ code: "40P01" })
                .mockResolvedValueOnce([]);

            const result = await orchestrator.expireOverdueRewards();

            expect(assetLog.expirePendingPastDeadline).toHaveBeenCalledTimes(2);
            expect(result.affectedCount).toBe(0);
        });

        it("gives up after three deadlocks", async () => {
            const { orchestrator, assetLog } = buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline).mockRejectedValue({
                code: "40P01",
            });

            await expect(orchestrator.expireOverdueRewards()).rejects.toEqual({
                code: "40P01",
            });
            expect(assetLog.expirePendingPastDeadline).toHaveBeenCalledTimes(3);
        });

        it("does not retry another failure", async () => {
            const { orchestrator, assetLog } = buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline).mockRejectedValue(
                new Error("boom")
            );

            await expect(orchestrator.expireOverdueRewards()).rejects.toThrow(
                "boom"
            );
            expect(assetLog.expirePendingPastDeadline).toHaveBeenCalledTimes(1);
        });

        it("flips expired rewards with reason 'expired' and restores budget", async () => {
            const { orchestrator, assetLog, campaignRule } =
                buildOrchestrator();
            vi.mocked(assetLog.expirePendingPastDeadline).mockResolvedValue([
                {
                    id: "asset-9",
                    campaignRuleId: "campaign-3",
                    promotionId: null,
                    amount: "5",
                },
                {
                    id: "asset-10",
                    campaignRuleId: "campaign-3",
                    promotionId: null,
                    amount: "8",
                },
            ]);
            vi.mocked(campaignRule.restoreBudgetsBatch).mockResolvedValue({
                "campaign-3": 13,
            });

            const result = await orchestrator.expireOverdueRewards();

            expect(assetLog.expirePendingPastDeadline).toHaveBeenCalled();
            expect(result.affectedCount).toBe(2);
            expect(result.budgetRestoredByCampaign).toEqual({
                "campaign-3": 13,
            });
        });
    });
});

describe("RewardLifecycleOrchestrator subscription cycles", () => {
    const refundedCycle = {
        ...purchaseInteraction,
        payload: {
            subscription: {
                state: "resolved",
                kind: "renewal",
                cyclesCovered: 1,
                merchandiseAmount: 20,
                counted: true,
                providerSubscriptionIds: ["sub-1"],
            },
        },
    } as InteractionLogSelect;

    it("resyncs the plan when a refunded order was a billing cycle", async () => {
        const { orchestrator, assetLog, interactionLog, subscriptionPlan } =
            buildOrchestrator();
        vi.mocked(
            interactionLog.cancelPurchaseInteractionByExternalId
        ).mockResolvedValue(refundedCycle);
        vi.mocked(assetLog.cancelPendingByInteractionLogs).mockResolvedValue(
            []
        );

        await orchestrator.cancelForRefund({
            merchantId: "m1",
            externalId: "order-42",
        });

        expect(subscriptionPlan.syncPlan).toHaveBeenCalledWith(
            "m1",
            "group-1",
            { refundedInteractionId: "interaction-1" }
        );
    });

    it("resyncs the group a merge moved the refunded cycle to", async () => {
        const { orchestrator, assetLog, interactionLog, subscriptionPlan } =
            buildOrchestrator();
        vi.mocked(
            interactionLog.cancelPurchaseInteractionByExternalId
        ).mockResolvedValue(refundedCycle);
        vi.mocked(assetLog.cancelPendingByInteractionLogs).mockResolvedValue(
            []
        );
        vi.mocked(interactionLog.findPurchaseByExternalId).mockResolvedValue({
            ...refundedCycle,
            identityGroupId: "merged-group",
            cancelledAt: new Date(),
        });

        await orchestrator.cancelForRefund({
            merchantId: "m1",
            externalId: "order-42",
        });

        expect(subscriptionPlan.syncPlan).toHaveBeenCalledWith(
            "m1",
            "merged-group",
            { refundedInteractionId: "interaction-1" }
        );
    });

    it("resyncs a replayed refund whose first attempt could not", async () => {
        const { orchestrator, interactionLog, subscriptionPlan } =
            buildOrchestrator();
        vi.mocked(
            interactionLog.cancelPurchaseInteractionByExternalId
        ).mockResolvedValue(null);
        vi.mocked(interactionLog.findPurchaseByExternalId).mockResolvedValue({
            ...refundedCycle,
            cancelledAt: new Date(),
        });

        await orchestrator.cancelForRefund({
            merchantId: "m1",
            externalId: "order-42",
        });

        expect(subscriptionPlan.syncPlan).toHaveBeenCalledWith(
            "m1",
            "group-1",
            { refundedInteractionId: "interaction-1" }
        );
    });

    it("leaves a plain purchase refund alone", async () => {
        const { orchestrator, assetLog, interactionLog, subscriptionPlan } =
            buildOrchestrator();
        vi.mocked(
            interactionLog.cancelPurchaseInteractionByExternalId
        ).mockResolvedValue(purchaseInteraction);
        vi.mocked(assetLog.cancelPendingByInteractionLogs).mockResolvedValue(
            []
        );

        await orchestrator.cancelForRefund({
            merchantId: "m1",
            externalId: "order-42",
        });

        expect(subscriptionPlan.syncPlan).not.toHaveBeenCalled();
    });

    describe("when the plan cannot be resynced", () => {
        const refundWith = async (
            syncPlan: (mock: ReturnType<typeof vi.fn>) => void
        ) => {
            const built = buildOrchestrator();
            vi.mocked(
                built.interactionLog.cancelPurchaseInteractionByExternalId
            ).mockResolvedValue(refundedCycle);
            vi.mocked(
                built.assetLog.cancelPendingByInteractionLogs
            ).mockResolvedValue([
                { id: "a", campaignRuleId: "c1", amount: "5" },
            ]);
            syncPlan(built.subscriptionPlan.syncPlan);
            const refund = built.orchestrator.cancelForRefund({
                merchantId: "m1",
                externalId: "order-42",
            });
            return { built, refund };
        };

        it("fails the refund after restoring the budget when the sync throws", async () => {
            const { built, refund } = await refundWith((sync) =>
                sync.mockRejectedValue(new Error("boom"))
            );

            await expect(refund).rejects.toThrow("boom");
            expect(built.campaignRule.restoreBudgetsBatch).toHaveBeenCalled();
        });

        it("hands a step the refund sync left held to the reward job, which can price it", async () => {
            const { built, refund } = await refundWith((sync) =>
                sync.mockResolvedValue({ deferred: false, unreleased: true })
            );

            await refund;

            expect(
                built.interactionLog.reopenPlanCheckouts
            ).toHaveBeenCalledWith("group-1");
            expect(emit).toHaveBeenCalledWith("newInteraction");
        });

        it("reopens no checkout when the refund sync left nothing held", async () => {
            const { built, refund } = await refundWith((sync) =>
                sync.mockResolvedValue({ deferred: false, unreleased: false })
            );

            await refund;

            expect(
                built.interactionLog.reopenPlanCheckouts
            ).not.toHaveBeenCalled();
        });

        it("fails the refund when the sync is deferred", async () => {
            const { refund } = await refundWith((sync) =>
                sync.mockResolvedValue({ deferred: true })
            );

            await expect(refund).rejects.toThrow("deferred");
        });
    });

    it("tracks one expiry per plan and recipient, not one per step", async () => {
        const { orchestrator, assetLog } = buildOrchestrator();
        const step = (
            id: string,
            group: string,
            planStep: number | null,
            releasedAt: Date | null = null
        ) => ({
            id,
            campaignRuleId: "c1",
            amount: "5",
            identityGroupId: group,
            planStep,
            releasedAt,
        });
        vi.mocked(assetLog.expirePendingPastDeadline).mockResolvedValue([
            step("a", "g1", 2),
            step("b", "g1", 3),
            step("c", "g2", 2),
            step("d", "g3", null),
            step("e", "g4", 1, new Date()),
        ]);

        await orchestrator.expireOverdueRewards();

        expect(track).toHaveBeenCalledTimes(2);
        expect(track).toHaveBeenCalledWith("subscription_plan_expired", "g1", {
            campaign_id: "c1",
            steps: 2,
        });
        expect(track).toHaveBeenCalledWith("subscription_plan_expired", "g2", {
            campaign_id: "c1",
            steps: 1,
        });
    });
});
