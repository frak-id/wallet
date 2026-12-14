import { eventEmitter, log, productEvents } from "@backend-infrastructure";
import { isDeadlock, sumAmountsBy } from "@backend-utils";
import type { CampaignRuleRepository } from "../domain/campaign/repositories/CampaignRuleRepository";
import type { PromotionRepository } from "../domain/promotion/repositories/PromotionRepository";
import type {
    AssetLogRepository,
    TerminatedReward,
} from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import type { CancellationReason } from "../domain/rewards/schemas";
import type { PurchasePayload } from "../domain/rewards/types";
import type { SubscriptionPlanOrchestrator } from "./reward";

type CancelForRefundParams = {
    merchantId: string;
    /** Platform order id (e.g. Shopify `order.id`, WC `order_id`). */
    externalId: string;
};

type LifecycleResult = {
    /** Number of rewards moved to a terminal non-settled state. */
    affectedCount: number;
    /** Total amount restored to each campaign budget, keyed by `campaignRuleId`. */
    budgetRestoredByCampaign: Record<string, number>;
    /** Total amount restored to each promotion budget, keyed by `promotionId`. */
    budgetRestoredByPromotion: Record<string, number>;
};

const EXPIRY_DEADLOCK_ATTEMPTS = 3;

const emptyResult = (): LifecycleResult => ({
    affectedCount: 0,
    budgetRestoredByCampaign: {},
    budgetRestoredByPromotion: {},
});

/**
 * Owns the post-creation lifecycle of `pending` rewards: refund-driven
 * cancellation and natural expiration.
 *
 * For refunds we void in two atomic UPDATE…RETURNINGs:
 *  1. `interaction_logs.cancelled_at` so the reward calculator can never
 *     spawn fresh rewards from this interaction (and locks the row, so a
 *     concurrent cron run blocks until it commits or sees the cancellation).
 *  2. `asset_logs` rows still in the `pending` lockup window flip to a
 *     terminal non-settled state, plus `restoreBudgetsBatch` for the
 *     released amounts.
 *
 * `processing` and `settled` rewards are out of bounds — the only safety
 * window for a refund is the lockup period configured on the campaign.
 */
export class RewardLifecycleOrchestrator {
    constructor(
        private readonly assetLogRepository: AssetLogRepository,
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly campaignRuleRepository: CampaignRuleRepository,
        private readonly promotionRepository: PromotionRepository,
        private readonly subscriptionPlanOrchestrator: SubscriptionPlanOrchestrator
    ) {}

    /**
     * Cancel any pending rewards triggered by a now-refunded purchase and
     * restore each affected campaign's budget. Idempotent: a second call
     * after the interaction is already cancelled returns an empty result.
     *
     * Safe to invoke even when no purchase interaction exists yet (refund
     * webhook arrived before any claim/identity resolution): the downstream
     * orchestrators inspect the persisted purchase status and create the
     * matching cancelled interaction themselves.
     *
     * A refunded subscription cycle takes its unpaid step back; when that
     * cannot be done now this throws, and a replayed refund tries again.
     */
    async cancelForRefund(
        params: CancelForRefundParams
    ): Promise<LifecycleResult> {
        const cancelledInteraction =
            await this.interactionLogRepository.cancelPurchaseInteractionByExternalId(
                params
            );

        if (!cancelledInteraction) {
            log.debug(
                params,
                "Refund cancellation: no active purchase interaction to void"
            );
            const known =
                await this.interactionLogRepository.findPurchaseByExternalId(
                    params
                );
            if (known?.cancelledAt) await this.resyncRefundedCycle(known);
            return emptyResult();
        }

        const terminated =
            await this.assetLogRepository.cancelPendingByInteractionLogs(
                [cancelledInteraction.id],
                "refund"
            );
        const result = await this.finalize(terminated, "refund", {
            ...params,
            interactionLogId: cancelledInteraction.id,
            scope: "refund",
        });
        // Re-read: a merge since the cancel may have moved the cycle to another group.
        const current =
            await this.interactionLogRepository.findPurchaseByExternalId(
                params
            );
        await this.resyncRefundedCycle(current ?? cancelledInteraction);
        return result;
    }

    /**
     * Find rewards whose expiration has elapsed, mark them `expired`, and
     * restore their campaigns' budget. Driven by the daily expiration cron.
     */
    async expireOverdueRewards(): Promise<LifecycleResult> {
        const terminated = await this.expirePastDeadline();
        this.trackExpiredPlans(terminated);
        return this.finalize(terminated, "expired", { scope: "expiration" });
    }

    /** The expiry UPDATE can lose a lock-order race with a plan sync; the aborted statement changed nothing, so it re-runs. */
    private async expirePastDeadline() {
        for (let attempt = 1; ; attempt++) {
            try {
                return await this.assetLogRepository.expirePendingPastDeadline();
            } catch (err) {
                if (!isDeadlock(err) || attempt >= EXPIRY_DEADLOCK_ATTEMPTS) {
                    throw err;
                }
                log.warn({ attempt }, "Reward expiry hit a deadlock, retrying");
            }
        }
    }

    /** A refunded cycle takes its step back while the step is unpaid. */
    private async resyncRefundedCycle(interaction: {
        id: string;
        merchantId: string | null;
        identityGroupId: string | null;
        payload: unknown;
    }): Promise<void> {
        const { subscription } = interaction.payload as PurchasePayload;
        if (
            subscription?.state !== "resolved" ||
            !interaction.merchantId ||
            !interaction.identityGroupId
        ) {
            return;
        }
        const sync = await this.subscriptionPlanOrchestrator.syncPlan(
            interaction.merchantId,
            interaction.identityGroupId,
            { refundedInteractionId: interaction.id }
        );
        if (sync.deferred) {
            throw new Error(
                `Plan resync of refunded cycle ${interaction.id} deferred`
            );
        }
        if (sync.unreleased) {
            // The reward job's next sync prices and releases what this one left held.
            await this.interactionLogRepository.reopenPlanCheckouts(
                interaction.identityGroupId
            );
            eventEmitter.emit("newInteraction");
        }
    }

    /** A plan lapses through its held steps; a released step expiring unclaimed is not the plan expiring. */
    private trackExpiredPlans(
        terminated: {
            campaignRuleId: string | null;
            identityGroupId: string;
            planStep: number | null;
            releasedAt: Date | null;
        }[]
    ): void {
        const byRecipient = new Map<
            string,
            { campaignId: string; group: string; steps: number }
        >();
        for (const row of terminated) {
            if (
                row.planStep === null ||
                row.releasedAt !== null ||
                !row.campaignRuleId
            ) {
                continue;
            }
            const key = `${row.campaignRuleId}:${row.identityGroupId}`;
            const entry = byRecipient.get(key) ?? {
                campaignId: row.campaignRuleId,
                group: row.identityGroupId,
                steps: 0,
            };
            entry.steps++;
            byRecipient.set(key, entry);
        }
        for (const { campaignId, group, steps } of byRecipient.values()) {
            productEvents.track("subscription_plan_expired", group, {
                campaign_id: campaignId,
                steps,
            });
        }
    }

    /** Restore campaign and promotion budgets and emit a structured log. */
    private async finalize(
        terminated: TerminatedReward[],
        reason: CancellationReason,
        logCtx: Record<string, unknown>
    ): Promise<LifecycleResult> {
        if (terminated.length === 0) {
            return emptyResult();
        }

        const byPromotion = sumAmountsBy(
            terminated,
            (reward) => reward.promotionId
        );
        const [budgetRestoredByCampaign] = await Promise.all([
            this.campaignRuleRepository.restoreBudgetsBatch(terminated),
            byPromotion.size > 0
                ? this.promotionRepository.restore(byPromotion)
                : undefined,
        ]);
        const budgetRestoredByPromotion = Object.fromEntries(byPromotion);

        log.info(
            {
                ...logCtx,
                reason,
                affectedCount: terminated.length,
                budgetRestoredByCampaign,
                budgetRestoredByPromotion,
            },
            "Reward lifecycle: terminated rewards and restored budgets"
        );

        return {
            affectedCount: terminated.length,
            budgetRestoredByCampaign,
            budgetRestoredByPromotion,
        };
    }
}
