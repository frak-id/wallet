import { describe, expect, it, vi } from "vitest";
import type { CampaignRuleRepository } from "../domain/campaign/repositories/CampaignRuleRepository";
import type { PromotionRepository } from "../domain/promotion/repositories/PromotionRepository";
import type { InteractionLogSelect } from "../domain/rewards";
import type { AssetLogRepository } from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import { RewardLifecycleOrchestrator } from "./RewardLifecycleOrchestrator";

vi.mock("@backend-infrastructure", () => ({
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
    } as unknown as InteractionLogRepository;

    const campaignRule = {
        restoreBudgetsBatch: vi.fn(),
    } as unknown as CampaignRuleRepository;

    const promotion = {
        restore: vi.fn(),
    } as unknown as PromotionRepository;

    const orchestrator = new RewardLifecycleOrchestrator(
        assetLog,
        interactionLog,
        campaignRule,
        promotion
    );

    return { orchestrator, assetLog, interactionLog, campaignRule, promotion };
};

const purchaseInteraction = {
    id: "interaction-1",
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
