import { isDeepStrictEqual } from "node:util";
import { eventEmitter, log, productEvents } from "@backend-infrastructure";
import { and, eq, isNull } from "drizzle-orm";
import type { Address } from "viem";
import type { ReferralService } from "../domain/attribution";
import {
    buildTimeContext,
    type CalculatedReward,
    type CampaignTrigger,
    type ReferralChainFetcher,
} from "../domain/campaign";
import type { CampaignRuleRepository } from "../domain/campaign/repositories/CampaignRuleRepository";
import type { RuleEngineService } from "../domain/campaign/services/RuleEngineService";
import type { MerchantRepository } from "../domain/merchant/repositories/MerchantRepository";
import type { PurchaseRepository } from "../domain/purchases";
import { FRAK_REFERRAL_IDENTITY_GROUP_ID } from "../domain/referral-code/constants";
import {
    type AssetLogSelect,
    assetLogsTable,
    type InteractionLogSelect,
    interactionLogsTable,
} from "../domain/rewards/db/schema";
import type { AssetLogRepository } from "../domain/rewards/repositories/AssetLogRepository";
import type { InteractionLogRepository } from "../domain/rewards/repositories/InteractionLogRepository";
import type {
    CreateAssetLogParams,
    PurchasePayload,
} from "../domain/rewards/types";
import {
    db,
    type PgTx,
    withAdvisoryLock,
} from "../infrastructure/persistence/postgres";
import type { IdentityOrchestrator } from "./identity";
import type { PromotionOrchestrator } from "./promotion";
import {
    createFrakShareFilter,
    type InteractionContextBuilder,
    type PolicyReward,
    payFrakShareAsWelcomeBonus,
    type SubscriptionPlanOrchestrator,
} from "./reward";
import {
    isWithheld,
    toInteractionSubscription,
} from "./subscriptionInteraction";
import { writeInteractionSubscription } from "./writeInteractionSubscription";

type BatchProcessResult = {
    processedCount: number;
    rewardsCreated: number;
    /** Subset of `rewardsCreated` that are Frak welcome bonuses. */
    welcomeBonusesCreated: number;
    /** Frak-paid promotion boosts, on top of `rewardsCreated`. */
    boostsCreated: number;
    /** Interactions left unprocessed because a reward couldn't be priced. */
    deferredCount: number;
    errors: {
        interactionLogId: string;
        error: string;
    }[];
};

type ProcessSingleResult = {
    success: boolean;
    rewardsCreated: number;
    welcomeBonusesCreated?: number;
    boostsCreated?: number;
    /** True when the interaction was already cancelled by a concurrent refund. */
    cancelled?: boolean;
    /** True when left unprocessed for a later retry (unpriceable reward). */
    deferred?: boolean;
    error?: string;
};

type MerchantGroupResult = Pick<
    BatchProcessResult,
    | "processedCount"
    | "rewardsCreated"
    | "welcomeBonusesCreated"
    | "boostsCreated"
    | "deferredCount"
    | "errors"
>;

// Interactions within a merchant stay sequential because per-user reward
// caps are enforced via COUNT queries, not row locks; merchants themselves
// are independent and run concurrently.
const MERCHANT_CONCURRENCY = 5;

function isCountedSubscriptionCheckout(
    interaction: InteractionLogSelect
): boolean {
    if (interaction.type !== "purchase") return false;
    const { subscription } = interaction.payload as PurchasePayload;
    return (
        subscription?.state === "resolved" &&
        subscription.kind === "checkout" &&
        subscription.counted
    );
}

/** Whether the rows open a subscription plan, whose first step is still to release. */
function opensPlan(created: Pick<AssetLogSelect, "planStep">[]): boolean {
    return created.some((asset) => asset.planStep !== null);
}

export class BatchRewardOrchestrator {
    constructor(
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly assetLogRepository: AssetLogRepository,
        private readonly ruleEngineService: RuleEngineService,
        private readonly referralService: ReferralService,
        private readonly identityOrchestrator: IdentityOrchestrator,
        private readonly contextBuilder: InteractionContextBuilder,
        private readonly merchantRepository: MerchantRepository,
        private readonly campaignRuleRepository: CampaignRuleRepository,
        private readonly promotionOrchestrator: PromotionOrchestrator,
        private readonly subscriptionPlanOrchestrator: SubscriptionPlanOrchestrator,
        private readonly purchaseRepository: PurchaseRepository
    ) {}

    async processPendingInteractions(options: {
        limit: number;
    }): Promise<BatchProcessResult> {
        const interactions =
            await this.interactionLogRepository.findUnprocessedForRewards({
                limit: options.limit,
            });

        if (interactions.length === 0) {
            return {
                processedCount: 0,
                rewardsCreated: 0,
                welcomeBonusesCreated: 0,
                boostsCreated: 0,
                deferredCount: 0,
                errors: [],
            };
        }

        log.debug(
            { count: interactions.length },
            "Processing pending interactions"
        );

        const result: BatchProcessResult = {
            processedCount: 0,
            rewardsCreated: 0,
            welcomeBonusesCreated: 0,
            boostsCreated: 0,
            deferredCount: 0,
            errors: [],
        };

        const merchantGroups = [...this.groupByMerchant(interactions)];

        for (let i = 0; i < merchantGroups.length; i += MERCHANT_CONCURRENCY) {
            const batch = merchantGroups.slice(i, i + MERCHANT_CONCURRENCY);
            const batchResults = await Promise.all(
                batch.map(([merchantId, merchantInteractions]) =>
                    this.processMerchantGroup(merchantId, merchantInteractions)
                )
            );

            for (const groupResult of batchResults) {
                result.processedCount += groupResult.processedCount;
                result.rewardsCreated += groupResult.rewardsCreated;
                result.welcomeBonusesCreated +=
                    groupResult.welcomeBonusesCreated;
                result.boostsCreated += groupResult.boostsCreated;
                result.deferredCount += groupResult.deferredCount;
                result.errors.push(...groupResult.errors);
            }
        }

        log.info(
            {
                processedCount: result.processedCount,
                rewardsCreated: result.rewardsCreated,
                welcomeBonusesCreated: result.welcomeBonusesCreated,
                boostsCreated: result.boostsCreated,
                deferredCount: result.deferredCount,
                errorCount: result.errors.length,
            },
            "Batch reward processing completed"
        );

        return result;
    }

    private async processMerchantGroup(
        merchantId: string,
        merchantInteractions: InteractionLogSelect[]
    ): Promise<MerchantGroupResult> {
        const groupResult: MerchantGroupResult = {
            processedCount: 0,
            rewardsCreated: 0,
            welcomeBonusesCreated: 0,
            boostsCreated: 0,
            deferredCount: 0,
            errors: [],
        };

        for (const interaction of merchantInteractions) {
            const processResult = await this.processSingleInteraction(
                interaction,
                merchantId
            );

            if (processResult.deferred) {
                groupResult.deferredCount++;
            } else if (processResult.success) {
                groupResult.processedCount++;
                groupResult.rewardsCreated += processResult.rewardsCreated;
                groupResult.welcomeBonusesCreated +=
                    processResult.welcomeBonusesCreated ?? 0;
                groupResult.boostsCreated += processResult.boostsCreated ?? 0;
            } else if (processResult.error) {
                groupResult.errors.push({
                    interactionLogId: interaction.id,
                    error: processResult.error,
                });
            }
        }

        return groupResult;
    }

    private groupByMerchant(
        interactions: InteractionLogSelect[]
    ): Map<string, InteractionLogSelect[]> {
        const grouped = new Map<string, InteractionLogSelect[]>();

        for (const interaction of interactions) {
            if (!interaction.merchantId) continue;

            const existing = grouped.get(interaction.merchantId) ?? [];
            existing.push(interaction);
            grouped.set(interaction.merchantId, existing);
        }

        return grouped;
    }

    private async processSingleInteraction(
        interaction: InteractionLogSelect,
        merchantId: string
    ): Promise<ProcessSingleResult> {
        const { identityGroupId } = interaction;
        if (identityGroupId && isCountedSubscriptionCheckout(interaction)) {
            // Two checkouts of one subscriber must not both open a plan.
            return withAdvisoryLock(
                `subscription-plan:${merchantId}:${identityGroupId}`,
                () => this.evaluateInteraction(interaction, merchantId)
            );
        }
        return this.evaluateInteraction(interaction, merchantId);
    }

    private async evaluateInteraction(
        interaction: InteractionLogSelect,
        merchantId: string
    ): Promise<ProcessSingleResult> {
        // Budget consumed during rule evaluation must be released on any path
        // that does not persist the matching rewards; declared out here so the
        // catch can compensate too. Success and catch paths are mutually
        // exclusive, so the budget is never restored twice.
        let consumedByCampaign = new Map<string, number>();
        try {
            if (!interaction.identityGroupId) {
                return {
                    success: false,
                    rewardsCreated: 0,
                    error: "No identityGroupId on interaction",
                };
            }

            const subscriptionResult = await this.handleSubscriptionInteraction(
                interaction,
                merchantId,
                interaction.identityGroupId
            );
            if (subscriptionResult) return subscriptionResult;

            const walletAddress =
                await this.identityOrchestrator.getWalletForGroup(
                    interaction.identityGroupId
                );

            const time = buildTimeContext(interaction.createdAt);

            const { trigger, context, referralLinkId } =
                await this.contextBuilder.build(
                    interaction,
                    merchantId,
                    interaction.identityGroupId,
                    walletAddress
                );

            // Resolved once and shared between rule evaluation (to price
            // percentage/tiered rewards) and asset-log creation (token fallback).
            const merchantDefaultToken =
                (await this.merchantRepository.getDefaultRewardToken(
                    merchantId
                )) ?? undefined;

            const directReferrerId =
                context.attribution?.referrerIdentityGroupId ?? null;
            const userIdentityGroupId = interaction.identityGroupId;

            const evaluationResult = await this.ruleEngineService.evaluateRules(
                {
                    merchantId,
                    trigger,
                    context,
                    time,
                    merchantDefaultToken,
                    filterRewards: createFrakShareFilter({
                        frakIdentityGroupId: FRAK_REFERRAL_IDENTITY_GROUP_ID,
                        isBonusPayable: () =>
                            this.isWelcomeBonusPayable({
                                userIdentityGroupId,
                                merchantId,
                                trigger,
                                directReferrerId,
                            }),
                    }),
                },
                this.chainFetcherFor(directReferrerId, referralLinkId)
            );

            // A kept Frak share whose campaign then exceeds its budget leaves
            // the bonus unclaimed until the next purchase.
            consumedByCampaign = this.sumRewardAmountsByCampaign(
                evaluationResult.rewards
            );

            if (evaluationResult.deferForUnpriceableReward) {
                return await this.deferInteraction(
                    interaction,
                    merchantId,
                    evaluationResult.deferReason ?? "pricing_unavailable",
                    consumedByCampaign
                );
            }

            const rewards = payFrakShareAsWelcomeBonus(
                evaluationResult.rewards,
                FRAK_REFERRAL_IDENTITY_GROUP_ID,
                interaction.identityGroupId
            );

            const assetParams =
                rewards.length > 0
                    ? this.buildAssetLogParams(
                          rewards,
                          merchantId,
                          interaction.id,
                          merchantDefaultToken,
                          referralLinkId ?? undefined
                      )
                    : [];

            const plannedBoosts =
                assetParams.length > 0
                    ? await this.promotionOrchestrator.planBoosts({
                          merchantId,
                          rewards,
                          at: interaction.createdAt,
                          interactionLogId: interaction.id,
                          referralLinkId: referralLinkId ?? undefined,
                          merchantDefaultToken,
                      })
                    : [];

            // Atomically: lock the interaction, verify it isn't cancelled, then
            // insert the asset_logs and mark it processed. The `FOR UPDATE`
            // serializes against `cancelPurchaseInteractionByExternalId` so a
            // concurrent refund either:
            //  - blocks until this commits, then sees the freshly-inserted
            //    pending rewards and cancels them, or
            //  - wins the race, in which case we observe `cancelledAt` here
            //    and skip insertion entirely (still marking processed so the
            //    cron never picks this row up again).
            const txOutcome = await db.transaction(async (tx) => {
                const [fresh] = await tx
                    .select({
                        id: interactionLogsTable.id,
                        cancelledAt: interactionLogsTable.cancelledAt,
                        payload: interactionLogsTable.payload,
                    })
                    .from(interactionLogsTable)
                    .where(
                        and(
                            eq(interactionLogsTable.id, interaction.id),
                            isNull(interactionLogsTable.processedAt)
                        )
                    )
                    .for("update")
                    .limit(1);

                if (!fresh) {
                    // Another worker beat us to processing this row.
                    return {
                        cancelled: false,
                        createdAssets: [] as AssetLogSelect[],
                    };
                }

                if (fresh.cancelledAt) {
                    // Refund landed mid-flight — mark processed so the cron
                    // skips this row forever, and skip reward insertion.
                    await tx
                        .update(interactionLogsTable)
                        .set({ processedAt: new Date() })
                        .where(eq(interactionLogsTable.id, interaction.id));
                    return {
                        cancelled: true,
                        createdAssets: [] as AssetLogSelect[],
                    };
                }

                if (await this.hasSubscriptionMoved(interaction, fresh, tx)) {
                    return {
                        cancelled: false,
                        stale: true,
                        createdAssets: [] as AssetLogSelect[],
                    };
                }

                let createdAssets: AssetLogSelect[] = [];
                if (assetParams.length > 0) {
                    // Reserved in this tx: a rollback hands the promotion budget back too.
                    const boosts = await this.promotionOrchestrator.reserve(
                        plannedBoosts,
                        tx
                    );
                    createdAssets = await tx
                        .insert(assetLogsTable)
                        .values(
                            this.assetLogRepository.buildInserts([
                                ...assetParams,
                                ...boosts,
                            ])
                        )
                        .returning();
                }

                // A plan's checkout closes once its first step is released: until then any run syncs it again.
                if (!opensPlan(createdAssets)) {
                    await tx
                        .update(interactionLogsTable)
                        .set({ processedAt: new Date() })
                        .where(eq(interactionLogsTable.id, interaction.id));
                }

                return { cancelled: false, createdAssets };
            });

            await this.restoreUnpersistedBudget(
                consumedByCampaign,
                txOutcome.createdAssets
            );
            if ("stale" in txOutcome) {
                log.info(
                    { interactionLogId: interaction.id },
                    "Deferred interaction: its order's subscription state moved during the evaluation"
                );
                return { success: true, rewardsCreated: 0, deferred: true };
            }
            await this.startPlans(
                txOutcome.createdAssets,
                merchantId,
                interaction.identityGroupId,
                interaction.id
            );

            const brandAssets = txOutcome.createdAssets.filter(
                (asset) => asset.promotionId === null
            );
            const boostsCreated =
                txOutcome.createdAssets.length - brandAssets.length;

            try {
                // A boost is part of the reward it doubles: one notification each.
                await this.sendRewardPendingNotifications(
                    brandAssets,
                    merchantId
                );
            } catch (error) {
                log.warn(
                    { error },
                    "Failed to send reward pending notifications"
                );
            }

            log.debug(
                {
                    interactionLogId: interaction.id,
                    interactionType: interaction.type,
                    merchantId,
                    trigger,
                    rewardsCreated: brandAssets.length,
                    boostsCreated,
                    cancelled: txOutcome.cancelled,
                    budgetExceeded: evaluationResult.budgetExceeded,
                },
                txOutcome.cancelled
                    ? "Skipped reward creation — interaction cancelled mid-flight"
                    : "Processed interaction rewards"
            );

            return {
                success: true,
                rewardsCreated: brandAssets.length,
                welcomeBonusesCreated: brandAssets.filter(
                    (asset) => asset.recipientType === "welcome_bonus"
                ).length,
                boostsCreated,
                cancelled: txOutcome.cancelled,
            };
        } catch (error) {
            // We consumed budget before failing (buildAssetLogParams or the
            // insert tx threw, and the interaction stays unprocessed for retry).
            // Release all of it so the retry can consume cleanly.
            await this.restoreUnpersistedBudget(consumedByCampaign, []);

            const errorMessage =
                error instanceof Error ? error.message : String(error);

            log.error(
                {
                    interactionLogId: interaction.id,
                    interactionType: interaction.type,
                    error: errorMessage,
                },
                "Failed to process interaction"
            );

            return {
                success: false,
                rewardsCreated: 0,
                error: errorMessage,
            };
        }
    }

    /**
     * A pending order waits for its provider. A renewal, or a checkout of a
     * subscriber who already holds a plan, is a billing cycle: it is never
     * evaluated, it moves the plan forward.
     */
    private async handleSubscriptionInteraction(
        interaction: InteractionLogSelect,
        merchantId: string,
        identityGroupId: string
    ): Promise<ProcessSingleResult | null> {
        if (interaction.type !== "purchase") return null;
        const { subscription } = interaction.payload as PurchasePayload;
        if (!subscription) return null;

        if (subscription.state === "pending") {
            log.info(
                { interactionLogId: interaction.id },
                "Deferred interaction: subscription order not resolved yet"
            );
            return { success: true, rewardsCreated: 0, deferred: true };
        }

        const isCycle =
            subscription.kind === "renewal" ||
            (await this.subscriptionPlanOrchestrator.hasPlan(
                merchantId,
                identityGroupId
            ));
        if (!isCycle) return null;

        const sync = await this.subscriptionPlanOrchestrator.syncPlan(
            merchantId,
            identityGroupId
        );
        if (sync.deferred) {
            return { success: true, rewardsCreated: 0, deferred: true };
        }

        // Left open when a merge moved the cycle to another group since the read.
        await this.interactionLogRepository.markProcessedForGroup(
            interaction.id,
            identityGroupId
        );
        return { success: true, rewardsCreated: 0 };
    }

    /**
     * Called under the interaction's row lock, right before it is paid. The
     * purchase owns the subscription state: a state the evaluation did not see
     * is written onto the interaction, which is then left for a later run.
     */
    private async hasSubscriptionMoved(
        interaction: InteractionLogSelect,
        locked: Pick<InteractionLogSelect, "payload">,
        tx: PgTx
    ): Promise<boolean> {
        if (interaction.type !== "purchase" || !interaction.merchantId) {
            return false;
        }
        const evaluated = interaction.payload as PurchasePayload;
        const current = (locked.payload as PurchasePayload).subscription;
        if (!isDeepStrictEqual(current, evaluated.subscription)) return true;

        const order = await this.purchaseRepository.findSubscriptionState(
            {
                merchantId: interaction.merchantId,
                externalId: evaluated.orderId,
            },
            tx
        );
        if (!order?.subscription) return false;
        const { subscription } = order;
        const expected = toInteractionSubscription(subscription);
        if (!isWithheld(subscription) && isDeepStrictEqual(expected, current)) {
            return false;
        }
        await writeInteractionSubscription(
            this.interactionLogRepository,
            interaction.id,
            { ...order, subscription },
            { runner: tx }
        );
        return true;
    }

    /** An implicit Frak referrer (no link) is the whole chain when the user has none. */
    private chainFetcherFor(
        directReferrerId: string | null,
        referralLinkId: string | null
    ): ReferralChainFetcher {
        const implicitFrak =
            referralLinkId === null &&
            directReferrerId === FRAK_REFERRAL_IDENTITY_GROUP_ID;
        return async (args) => {
            const chain = await this.referralService.getReferralChain(args);
            if (chain.length > 0 || !implicitFrak) return chain;
            return [
                { identityGroupId: FRAK_REFERRAL_IDENTITY_GROUP_ID, depth: 1 },
            ];
        };
    }

    /** Only a purchase by a user whose direct referrer is Frak can claim; no lookup otherwise (hot path). */
    private async isWelcomeBonusPayable(params: {
        userIdentityGroupId: string;
        merchantId: string;
        trigger: CampaignTrigger;
        directReferrerId: string | null;
    }): Promise<boolean> {
        if (
            params.trigger !== "purchase" ||
            params.directReferrerId !== FRAK_REFERRAL_IDENTITY_GROUP_ID
        ) {
            return false;
        }
        return !(await this.assetLogRepository.hasLiveWelcomeBonus(
            params.userIdentityGroupId,
            params.merchantId
        ));
    }

    private sumRewardAmountsByCampaign(
        rewards: CalculatedReward[]
    ): Map<string, number> {
        const byCampaign = new Map<string, number>();
        for (const reward of rewards) {
            byCampaign.set(
                reward.campaignRuleId,
                (byCampaign.get(reward.campaignRuleId) ?? 0) + reward.amount
            );
        }
        return byCampaign;
    }

    /**
     * Release the slice of campaign budget consumed during rule evaluation but
     * not persisted as a pending reward. `created` are the rows actually
     * inserted; anything consumed beyond them per campaign is restored. Runs on
     * exactly one of the success/catch paths, so it never double-restores; a
     * failed restore is logged, never thrown, so it cannot mask the outcome.
     */
    private async restoreUnpersistedBudget(
        consumedByCampaign: Map<string, number>,
        created: AssetLogSelect[]
    ): Promise<void> {
        if (consumedByCampaign.size === 0) return;

        const insertedByCampaign = new Map<string, number>();
        for (const asset of created) {
            if (!asset.campaignRuleId) continue;
            insertedByCampaign.set(
                asset.campaignRuleId,
                (insertedByCampaign.get(asset.campaignRuleId) ?? 0) +
                    Number.parseFloat(asset.amount)
            );
        }

        for (const [campaignRuleId, consumed] of consumedByCampaign) {
            const toRestore =
                consumed - (insertedByCampaign.get(campaignRuleId) ?? 0);
            if (toRestore <= 0) continue;
            try {
                await this.campaignRuleRepository.restoreBudget(
                    campaignRuleId,
                    [{ amount: toRestore }]
                );
            } catch (error) {
                log.warn(
                    { error, campaignRuleId, amount: toRestore },
                    "Failed to restore unspent campaign budget"
                );
            }
        }
    }

    /**
     * Leave the interaction unprocessed (processed_at stays NULL) so the next
     * cron run re-evaluates it — pricing failures are transient (FX/token rate
     * providers down) and rare, so the cron cadence is the retry policy, same
     * as the generic error path. Budget consumed by sibling campaigns is
     * released so the retry is clean.
     */
    private async deferInteraction(
        interaction: InteractionLogSelect,
        merchantId: string,
        reason: string,
        consumedByCampaign: Map<string, number>
    ): Promise<ProcessSingleResult> {
        await this.restoreUnpersistedBudget(consumedByCampaign, []);
        log.info(
            { interactionLogId: interaction.id, merchantId, reason },
            "Deferred interaction: reward not priceable, will retry next run"
        );
        return { success: true, rewardsCreated: 0, deferred: true };
    }

    private buildAssetLogParams(
        rewards: PolicyReward[],
        merchantId: string,
        interactionLogId: string,
        merchantDefaultToken: Address | undefined,
        referralLinkId: string | undefined
    ): CreateAssetLogParams[] {
        const params: CreateAssetLogParams[] = [];

        for (const reward of rewards) {
            const resolvedToken =
                reward.token ?? merchantDefaultToken ?? undefined;

            if (reward.type === "token" && !resolvedToken) {
                log.warn(
                    {
                        merchantId,
                        campaignRuleId: reward.campaignRuleId,
                        interactionLogId,
                        recipient: reward.recipient,
                    },
                    "Skipping token reward with no resolved token address"
                );
                continue;
            }

            params.push({
                identityGroupId: reward.recipientIdentityGroupId,
                merchantId,
                campaignRuleId: reward.campaignRuleId,
                assetType: reward.type,
                amount: reward.amount,
                tokenAddress: resolvedToken,
                recipientType: reward.recipient,
                referralLinkId,
                interactionLogId,
                chainDepth: reward.chainDepth,
                expirationDays: reward.expirationDays,
                lockupSeconds: reward.lockupSeconds,
                held: reward.held,
                planStep: reward.planStep,
            });
        }

        return params;
    }

    /**
     * The plan's first cycle is already paid: release what it earned, without a
     * second announcement, then close the checkout. A deferred or failed release
     * leaves it open, so the cron's plan-holder path syncs it again.
     */
    private async startPlans(
        created: AssetLogSelect[],
        merchantId: string,
        refereeGroupId: string,
        interactionId: string
    ): Promise<void> {
        if (!opensPlan(created)) return;

        const stepsByCampaign = new Map<string, Set<number>>();
        for (const asset of created) {
            if (asset.planStep === null || !asset.campaignRuleId) continue;
            const steps =
                stepsByCampaign.get(asset.campaignRuleId) ?? new Set();
            steps.add(asset.planStep);
            stepsByCampaign.set(asset.campaignRuleId, steps);
        }
        for (const [campaignId, steps] of stepsByCampaign) {
            productEvents.track("subscription_plan_created", refereeGroupId, {
                campaign_id: campaignId,
                steps: steps.size,
            });
        }
        try {
            const sync = await this.subscriptionPlanOrchestrator.syncPlan(
                merchantId,
                refereeGroupId,
                { notifyUnlocks: false }
            );
            if (sync.deferred) return;
            await this.interactionLogRepository.markProcessedForGroup(
                interactionId,
                refereeGroupId
            );
        } catch (error) {
            log.warn(
                { error, interactionLogId: interactionId },
                "Failed to release the first plan step"
            );
        }
    }

    private async sendRewardPendingNotifications(
        assets: Pick<
            AssetLogSelect,
            | "identityGroupId"
            | "planStep"
            | "campaignRuleId"
            | "interactionLogId"
            | "recipientType"
        >[],
        merchantId: string
    ) {
        if (assets.length === 0) return;

        const uniqueGroupIds = [
            ...new Set(assets.map((asset) => asset.identityGroupId)),
        ];
        const walletByGroupId = new Map<string, Address | null>();
        await Promise.all(
            uniqueGroupIds.map(async (groupId) => {
                const wallet =
                    await this.identityOrchestrator.getWalletForGroup(groupId);
                walletByGroupId.set(groupId, wallet);
            })
        );

        // The steps of one plan are one reward, not five.
        const countedPlans = new Set<string>();
        const walletCounts = new Map<Address, number>();
        for (const asset of assets) {
            const wallet = walletByGroupId.get(asset.identityGroupId);
            if (!wallet) continue;
            if (asset.planStep !== null) {
                const planKey = `${wallet}:${asset.campaignRuleId}:${asset.interactionLogId}:${asset.recipientType}`;
                if (countedPlans.has(planKey)) continue;
                countedPlans.add(planKey);
            }
            walletCounts.set(wallet, (walletCounts.get(wallet) ?? 0) + 1);
        }

        eventEmitter.emit("notification", {
            type: "reward_pending",
            notifications: [...walletCounts.entries()].map(
                ([wallet, rewardCount]) => ({
                    wallets: [wallet] as Address[],
                    merchantId,
                    rewardCount,
                })
            ),
        });
    }
}
