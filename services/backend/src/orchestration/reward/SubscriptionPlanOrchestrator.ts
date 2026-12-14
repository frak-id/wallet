import { eventEmitter, log, productEvents } from "@backend-infrastructure";
import type { Address } from "viem";
import { subscriptionStepBy } from "../../domain/campaign";
import type { CampaignRuleSelect } from "../../domain/campaign/db/schema";
import type {
    BudgetRelease,
    CampaignRuleRepository,
} from "../../domain/campaign/repositories/CampaignRuleRepository";
import type { RewardCalculator } from "../../domain/campaign/services/RewardCalculator";
import type { RewardDefinition } from "../../domain/campaign/types";
import type { MerchantRepository } from "../../domain/merchant/repositories/MerchantRepository";
import type {
    AssetLogInsert,
    AssetLogSelect,
} from "../../domain/rewards/db/schema";
import type { AssetLogRepository } from "../../domain/rewards/repositories/AssetLogRepository";
import type {
    InteractionLogRepository,
    SubscriptionCycle,
} from "../../domain/rewards/repositories/InteractionLogRepository";
import { db, type PgTx } from "../../infrastructure/persistence/postgres";
import type { PricingRepository } from "../../infrastructure/pricing/PricingRepository";
import { roundAmount } from "../../utils/numeric";
import type { IdentityOrchestrator } from "../identity";
import {
    cyclesSinceAnchor,
    expiryAfter,
    findRearmable,
    inactivityDaysOf,
    isHeld,
    isMisattributed,
    isReleasedUnsettled,
    isSpendOpen,
    MS_PER_DAY,
    mapSteps,
    planLengthOf,
    repriceTarget,
    type StepCycle,
} from "./subscriptionPlan";

const DEFAULT_GRACE_DAYS = 90;

type SyncOptions = {
    /** Plan creation announces itself with `reward_pending`; only later steps unlock. */
    notifyUnlocks?: boolean;
    /** The refunded cycle's interaction: only a refund takes released steps back, and only that cycle's. */
    refundedInteractionId?: string;
};

export type PlanSyncResult = {
    /** A step could not be priced yet: nothing was applied, retry later. */
    deferred: boolean;
    /** An earned step stays held until a sync that can price it: a refund sync prices none. */
    unreleased: boolean;
};

type TxOutcome = {
    /** Steps this sync unlocked; a step released again for another cycle is not among them. */
    released: AssetLogSelect[];
    unreleased: boolean;
    /** Rows inserted to wake a dormant plan. */
    rearmedIds: string[];
    /** Analytics events, emitted once the transaction has committed. */
    afterCommit: (() => void)[];
};

type PlanPrefetch = {
    campaign: CampaignRuleSelect;
    /** Reward-token amount of each cycle an amount plan counts; absent for other plans. */
    tokenAmounts: Map<string, number> | undefined;
    /** Re-priced amount of a percentage step on its cycle (`null` keeps the estimate), by {@link priceKey}. */
    prices: Map<string, number | null>;
};

type Prefetch = {
    merchantToken: Address | undefined;
    plans: Map<string, PlanPrefetch>;
};

type PlanDeferral = Error & { deferred: true };

/** Thrown so a deferral rolls the whole sync back. */
const planDeferral = (): PlanDeferral =>
    Object.assign(new Error("Plan step not priceable yet"), {
        deferred: true as const,
    });

const isPlanDeferral = (error: unknown): error is PlanDeferral =>
    error instanceof Error && "deferred" in error && error.deferred === true;

const planKey = (row: AssetLogSelect) =>
    `${row.interactionLogId}:${row.campaignRuleId}`;

const compareStrings = (a: string, b: string): number =>
    a < b ? -1 : a > b ? 1 : 0;

const priceKey = (row: AssetLogSelect, stepCycle: StepCycle) =>
    `${row.recipientType}:${row.planStep}:${stepCycle.cycle.interactionLogId}`;

/**
 * The one reconciler of subscription plans: from the paid cycles of a
 * subscriber it derives the steps earned, then releases, re-prices, re-holds,
 * extends or re-arms the plan's rows to match. Idempotent.
 */
export class SubscriptionPlanOrchestrator {
    constructor(
        private readonly assetLogRepository: AssetLogRepository,
        private readonly interactionLogRepository: InteractionLogRepository,
        private readonly campaignRuleRepository: CampaignRuleRepository,
        private readonly merchantRepository: MerchantRepository,
        private readonly rewardCalculator: RewardCalculator,
        private readonly identityOrchestrator: IdentityOrchestrator,
        private readonly pricingRepository: PricingRepository
    ) {}

    hasPlan(merchantId: string, refereeGroupId: string): Promise<boolean> {
        return this.assetLogRepository.hasPlan(merchantId, refereeGroupId);
    }

    async syncPlan(
        merchantId: string,
        refereeGroupId: string,
        options: SyncOptions = {}
    ): Promise<PlanSyncResult> {
        let outcome: TxOutcome;
        try {
            const prefetch = await this.prefetch(
                merchantId,
                refereeGroupId,
                options.refundedInteractionId
            );
            if (!prefetch) return { deferred: false, unreleased: false };
            outcome = await db.transaction((tx) =>
                this.reconcile(tx, {
                    merchantId,
                    refereeGroupId,
                    prefetch,
                    refundedInteractionId: options.refundedInteractionId,
                })
            );
        } catch (error) {
            if (isPlanDeferral(error)) {
                log.info(
                    { merchantId, refereeGroupId },
                    "Plan sync deferred: step not priceable yet"
                );
                return { deferred: true, unreleased: false };
            }
            throw error;
        }

        for (const emit of outcome.afterCommit) emit();
        if (options.notifyUnlocks !== false) {
            // Plan creation announced step 1 already; only a re-armed one is news.
            const rearmed = new Set(outcome.rearmedIds);
            const unlocked = outcome.released.filter(
                (row) => row.planStep !== 1 || rearmed.has(row.id)
            );
            await this.announceUnlocks(merchantId, unlocked);
            for (const row of unlocked) {
                productEvents.track(
                    "subscription_step_unlocked",
                    row.identityGroupId,
                    {
                        recipient_type: row.recipientType,
                        step: row.planStep ?? 0,
                    }
                );
            }
        }
        return { deferred: false, unreleased: outcome.unreleased };
    }

    /**
     * Everything that needs a campaign read or an FX call, gathered before the
     * row locks are taken. `null`: a refund on a plan with no unpaid step left.
     */
    private async prefetch(
        merchantId: string,
        refereeGroupId: string,
        refundedInteractionId: string | undefined
    ): Promise<Prefetch | null> {
        const plans = new Map<string, PlanPrefetch>();
        const rows = await this.assetLogRepository.findPlanRows(
            db,
            merchantId,
            refereeGroupId
        );
        // A held step counts: a refund replayed after a crash must still report it unreleased.
        const unpaid = (row: AssetLogSelect) =>
            isHeld(row) || isReleasedUnsettled(row);
        if (refundedInteractionId && !rows.some(unpaid)) return null;
        const merchantToken =
            (await this.merchantRepository.getDefaultRewardToken(merchantId)) ??
            undefined;
        if (rows.length === 0) return { merchantToken, plans };

        const cycles = await this.interactionLogRepository.findCountedCycles(
            merchantId,
            refereeGroupId,
            db,
            refundedInteractionId
        );
        for (const [key, planRows] of this.groupPlans(rows)) {
            const planPrefetch = await this.prefetchPlan({
                rows: planRows,
                cycles,
                refundedInteractionId,
                refereeGroupId,
                merchantToken,
            });
            if (planPrefetch) plans.set(key, planPrefetch);
        }
        return { merchantToken, plans };
    }

    /**
     * A refund prices no cycle step: it only takes steps back, and the next
     * sync re-prices. An amount plan still needs its payments in token units.
     */
    private async prefetchPlan(params: {
        rows: AssetLogSelect[];
        cycles: SubscriptionCycle[];
        refundedInteractionId: string | undefined;
        refereeGroupId: string;
        merchantToken: Address | undefined;
    }): Promise<PlanPrefetch | null> {
        const { rows, cycles, refundedInteractionId, merchantToken } = params;
        const [first] = rows;
        if (!first?.interactionLogId || !first.campaignRuleId) return null;
        // A refunded checkout has already cancelled its whole plan.
        if (first.interactionLogId === refundedInteractionId) return null;
        const campaign = await this.campaignRuleRepository.findById(
            first.campaignRuleId
        );
        if (!campaign) return null;

        const anchorId = first.interactionLogId;
        const stepBy = subscriptionStepBy(campaign.rule);
        if (stepBy === "amount") {
            return {
                campaign,
                tokenAmounts: await this.tokenAmounts(
                    cyclesSinceAnchor(cycles, anchorId),
                    rows,
                    merchantToken
                ),
                prices: new Map(),
            };
        }
        if (stepBy !== "cycle" || refundedInteractionId) {
            return { campaign, tokenAmounts: undefined, prices: new Map() };
        }
        return {
            campaign,
            tokenAmounts: undefined,
            prices: await this.prefetchPrices({
                campaign,
                rows,
                cycles,
                anchorId,
                refereeGroupId: params.refereeGroupId,
                merchantToken,
            }),
        };
    }

    /** Prices, outside any lock, what the sync may re-price: the held steps, the ones a re-arm would wake, and the released ones it takes back. */
    private async prefetchPrices(params: {
        campaign: CampaignRuleSelect;
        rows: AssetLogSelect[];
        cycles: SubscriptionCycle[];
        anchorId: string;
        refereeGroupId: string;
        merchantToken: Address | undefined;
    }): Promise<Map<string, number | null>> {
        const { campaign, rows, cycles, anchorId } = params;
        const prices = new Map<string, number | null>();
        const { rewards, subscription } = campaign.rule;
        const lastCycle = cyclesSinceAnchor(cycles, anchorId).at(-1);
        if (!lastCycle) return prices;

        const stepCycles = mapSteps({
            subscription,
            cycles,
            anchorInteractionId: anchorId,
            planLength: planLengthOf(rewards),
            amountOf: (cycle) => cycle.merchandiseAmount,
        });
        const expiry = expiryAfter(lastCycle, inactivityDaysOf(campaign.rule));
        const candidates = [
            ...rows.filter(isHeld),
            ...findRearmable(rows, expiry),
            ...rows.filter((row) => isMisattributed(row, stepCycles)),
        ];
        for (const row of candidates) {
            const target = repriceTarget(rewards, row, stepCycles);
            if (!target) continue;
            const key = priceKey(row, target.stepCycle);
            if (prices.has(key)) continue;
            prices.set(
                key,
                await this.priceStep(
                    target.definition,
                    target.stepCycle,
                    params.refereeGroupId,
                    params.merchantToken,
                    row
                )
            );
        }
        return prices;
    }

    private async reconcile(
        tx: PgTx,
        params: {
            merchantId: string;
            refereeGroupId: string;
            prefetch: Prefetch;
            refundedInteractionId: string | undefined;
        }
    ): Promise<TxOutcome> {
        const { merchantId, refereeGroupId, prefetch } = params;
        const outcome: TxOutcome = {
            released: [],
            unreleased: false,
            rearmedIds: [],
            afterCommit: [],
        };
        const rows = await this.assetLogRepository.findPlanRows(
            tx,
            merchantId,
            refereeGroupId,
            true
        );
        if (rows.length === 0) return outcome;

        const cycles = await this.interactionLogRepository.findCountedCycles(
            merchantId,
            refereeGroupId,
            tx,
            params.refundedInteractionId
        );

        for (const [key, planRows] of this.groupPlans(rows)) {
            const [first] = planRows;
            const planPrefetch = prefetch.plans.get(key);
            if (!first?.interactionLogId || !planPrefetch) continue;

            const part = await this.reconcilePlan({
                tx,
                prefetched: planPrefetch,
                anchorId: first.interactionLogId,
                rows: planRows,
                cycles,
                refundedInteractionId: params.refundedInteractionId,
            });
            outcome.released.push(...part.released);
            outcome.unreleased ||= part.unreleased;
            outcome.rearmedIds.push(...part.rearmedIds);
            outcome.afterCommit.push(...part.afterCommit);
        }
        return outcome;
    }

    /** In campaign order: syncs lock campaign rows plan by plan, so every sync must take them in the same order. */
    private groupPlans(rows: AssetLogSelect[]): [string, AssetLogSelect[]][] {
        const plans = new Map<string, AssetLogSelect[]>();
        for (const row of rows) {
            const key = planKey(row);
            plans.set(key, [...(plans.get(key) ?? []), row]);
        }
        return [...plans.entries()].sort(
            ([keyA, [firstA]], [keyB, [firstB]]) =>
                compareStrings(
                    firstA?.campaignRuleId ?? "",
                    firstB?.campaignRuleId ?? ""
                ) || compareStrings(keyA, keyB)
        );
    }

    private async reconcilePlan(params: {
        tx: PgTx;
        prefetched: PlanPrefetch;
        anchorId: string;
        rows: AssetLogSelect[];
        /** Counted cycles, the refunded one still among them. */
        cycles: SubscriptionCycle[];
        refundedInteractionId: string | undefined;
    }): Promise<TxOutcome> {
        const { tx, anchorId, prefetched } = params;
        const { campaign, tokenAmounts } = prefetched;
        const { rewards, subscription } = campaign.rule;
        const afterCommit: (() => void)[] = [];
        const empty: TxOutcome = {
            released: [],
            unreleased: false,
            rearmedIds: [],
            afterCommit,
        };
        const cycles = params.cycles.filter(
            (cycle) => cycle.interactionLogId !== params.refundedInteractionId
        );
        // Every paid cycle keeps the plan alive, whether or not it earns a step.
        const lastCycle = cyclesSinceAnchor(cycles, anchorId).at(-1);
        if (!lastCycle) return empty;

        const stepsOf = (paid: SubscriptionCycle[]) =>
            mapSteps({
                subscription,
                cycles: paid,
                anchorInteractionId: anchorId,
                planLength: planLengthOf(rewards),
                amountOf: (cycle) => {
                    const amount = tokenAmounts
                        ? tokenAmounts.get(cycle.interactionLogId)
                        : cycle.merchandiseAmount;
                    if (amount === undefined) throw planDeferral();
                    return amount;
                },
            });
        const stepCycles = stepsOf(cycles);
        const earned = stepCycles.length;
        const expiry = expiryAfter(lastCycle, inactivityDaysOf(campaign.rule));
        const spendOpen = isSpendOpen(campaign);
        const refunding = params.refundedInteractionId !== undefined;
        // Both counts use today's rates, so only the refunded cycle's steps fall in between.
        const earnedBefore = refunding ? stepsOf(params.cycles).length : earned;
        let rows = await this.takeBack(
            tx,
            params.rows,
            stepCycles,
            earnedBefore
        );

        await this.assetLogRepository.extendHeldExpiry(
            tx,
            rows.filter(isHeld).map((row) => row.id),
            expiry
        );

        const rearmed = spendOpen
            ? await this.rearm(tx, campaign, rows, expiry, afterCommit)
            : [];
        rows = [...rows, ...rearmed];

        // Only cycle steps follow their cycle's payment; the others were exact at creation.
        const byCycle = subscriptionStepBy(campaign.rule) === "cycle";
        // A refund needs no FX: steps still waiting for their cycle's price stay held until the next sync.
        const repricedAmounts =
            byCycle && !refunding
                ? await this.reprice({
                      tx,
                      campaign,
                      rows: rows.filter(
                          (row) => isHeld(row) && (row.planStep ?? 0) <= earned
                      ),
                      stepCycles,
                      prices: prefetched.prices,
                      spendOpen,
                      afterCommit,
                  })
                : new Map<string, string>();

        rows = rows.map((row) => ({
            ...row,
            amount: repricedAmounts.get(row.id) ?? row.amount,
        }));

        const earnedHeld = rows.filter(
            (row) => isHeld(row) && (row.planStep ?? 0) <= earned
        );
        const releasable =
            byCycle && refunding
                ? earnedHeld.filter(
                      (row) => !repriceTarget(rewards, row, stepCycles)
                  )
                : earnedHeld;
        const released = await this.releaseEarned(
            tx,
            campaign,
            releasable,
            stepCycles
        );
        const releasedBefore = new Set(
            params.rows.filter(isReleasedUnsettled).map((row) => row.id)
        );
        return {
            released: released.filter((row) => !releasedBefore.has(row.id)),
            unreleased: releasable.length < earnedHeld.length,
            rearmedIds: rearmed.map((row) => row.id),
            afterCommit,
        };
    }

    private async releaseEarned(
        tx: PgTx,
        campaign: CampaignRuleSelect,
        toRelease: AssetLogSelect[],
        stepCycles: StepCycle[]
    ): Promise<AssetLogSelect[]> {
        const lockupMs = (campaign.rule.defaultLockupSeconds ?? 0) * 1000;
        const releasedIds = new Set(
            await this.assetLogRepository.releaseHeld(
                toRelease.map((row) => {
                    const cycle = stepCycles[(row.planStep ?? 1) - 1]?.cycle;
                    return {
                        id: row.id,
                        planCycleId: cycle?.interactionLogId,
                        availableAt:
                            cycle && lockupMs > 0
                                ? new Date(cycle.paidAt.getTime() + lockupMs)
                                : null,
                    };
                }),
                (campaign.rule.pendingRewardExpirationDays ??
                    DEFAULT_GRACE_DAYS) * MS_PER_DAY,
                tx
            )
        );
        return toRelease.filter((row) => releasedIds.has(row.id));
    }

    /**
     * Holds again the released, unpaid steps that the paid cycles do not give as
     * released: the ones a refund un-earned, and the ones earned by another
     * cycle, which the sync then prices and releases for that cycle.
     * @returns The rows as they stand after the hold.
     */
    private async takeBack(
        tx: PgTx,
        rows: AssetLogSelect[],
        stepCycles: StepCycle[],
        earnedBefore: number
    ): Promise<AssetLogSelect[]> {
        const earned = stepCycles.length;
        const taken = new Set(
            rows
                .filter((row) => {
                    const step = row.planStep ?? 0;
                    const unearned =
                        isReleasedUnsettled(row) &&
                        step > earned &&
                        step <= earnedBefore;
                    return unearned || isMisattributed(row, stepCycles);
                })
                .map((row) => row.id)
        );
        if (taken.size === 0) return rows;
        await this.assetLogRepository.reholdReleased([...taken], tx);
        const heldAt = new Date();
        return rows.map((row) =>
            taken.has(row.id)
                ? { ...row, releasedAt: null, planCycleId: null, heldAt }
                : row
        );
    }

    /**
     * Cycle payments in the plan's reward token, the unit of `stepAmount`. The
     * checkout counts only through its prepaid extra cycles, so a plain one needs
     * no rate; a rate (or token) that is missing where needed defers the sync.
     */
    private async tokenAmounts(
        cycles: SubscriptionCycle[],
        rows: AssetLogSelect[],
        merchantToken: Address | undefined
    ): Promise<Map<string, number>> {
        const amounts = new Map<string, number>();
        const token =
            rows.find((row) => row.tokenAddress)?.tokenAddress ?? merchantToken;
        for (const [index, cycle] of cycles.entries()) {
            const counts = index > 0 || cycle.cyclesCovered > 1;
            if (!counts) continue;
            if (cycle.merchandiseAmount <= 0) {
                amounts.set(cycle.interactionLogId, 0);
                continue;
            }
            if (!token) throw planDeferral();
            const conversion =
                await this.pricingRepository.convertFiatToTokenAmount({
                    token,
                    fiatAmount: cycle.merchandiseAmount,
                    currency: cycle.currency,
                });
            if (!conversion.converted) throw planDeferral();
            amounts.set(cycle.interactionLogId, conversion.tokenAmount);
        }
        return amounts;
    }

    /** A dormant plan wakes up: its expired steps get fresh held rows, budget permitting. */
    private async rearm(
        tx: PgTx,
        campaign: CampaignRuleSelect,
        rows: AssetLogSelect[],
        expiresAt: Date,
        afterCommit: (() => void)[]
    ): Promise<AssetLogSelect[]> {
        const candidates = findRearmable(rows, expiresAt);
        if (candidates.length === 0) return [];

        const total = roundAmount(
            candidates.reduce((sum, row) => sum + Number(row.amount), 0)
        );
        const budget = await this.campaignRuleRepository.consumeBudget(
            campaign.id,
            total,
            tx
        );
        if (!budget.success) {
            log.warn(
                { campaignId: campaign.id, total },
                "Plan re-arm skipped: campaign budget is short"
            );
            return [];
        }

        const now = new Date();
        const inserts: AssetLogInsert[] = candidates.map((row) => ({
            identityGroupId: row.identityGroupId,
            merchantId: row.merchantId,
            campaignRuleId: row.campaignRuleId,
            assetType: row.assetType,
            amount: row.amount,
            tokenAddress: row.tokenAddress,
            recipientType: row.recipientType,
            recipientWallet: row.recipientWallet,
            referralLinkId: row.referralLinkId,
            interactionLogId: row.interactionLogId,
            planStep: row.planStep,
            status: "pending",
            statusChangedAt: now,
            heldAt: now,
            expiresAt,
        }));
        const created = await this.assetLogRepository.insertPlanRows(
            tx,
            inserts
        );
        afterCommit.push(() =>
            productEvents.track("subscription_plan_rearmed", null, {
                campaign_id: campaign.id,
                steps: created.length,
            })
        );
        return created;
    }

    /** Percentage steps are priced on the cycle that earned them; budget follows the difference. */
    private async reprice(params: {
        tx: PgTx;
        campaign: CampaignRuleSelect;
        rows: AssetLogSelect[];
        stepCycles: StepCycle[];
        prices: Map<string, number | null>;
        spendOpen: boolean;
        afterCommit: (() => void)[];
    }): Promise<Map<string, string>> {
        const { tx, campaign, stepCycles, prices } = params;
        const changes: {
            row: AssetLogSelect;
            amount: number;
            delta: number;
        }[] = [];

        for (const row of params.rows) {
            const target = repriceTarget(
                campaign.rule.rewards,
                row,
                stepCycles
            );
            if (!target) continue;

            const amount = prices.get(priceKey(row, target.stepCycle));
            // Priced nowhere before the locks: the plan moved since, so retry later.
            if (amount === undefined) throw planDeferral();
            if (amount === null) continue;
            const delta = roundAmount(amount - Number(row.amount));
            if (delta !== 0) changes.push({ row, amount, delta });
        }

        const approved = await this.reserveDeltas(
            tx,
            campaign.id,
            changes,
            params.spendOpen
        );
        const repriced = new Map<string, string>();
        for (const { row, amount, delta } of changes) {
            if (!approved.has(row.id)) continue;
            await this.assetLogRepository.updatePlanRowAmount(
                tx,
                row.id,
                String(amount)
            );
            params.afterCommit.push(() =>
                productEvents.track(
                    "subscription_step_repriced",
                    row.identityGroupId,
                    {
                        recipient_type: row.recipientType,
                        step: row.planStep ?? 0,
                        delta,
                    }
                )
            );
            repriced.set(row.id, String(amount));
        }
        return repriced;
    }

    /**
     * Null keeps the estimate; a step that cannot be priced yet defers the
     * whole sync. The row's own token prices it, whatever the merchant's
     * default has become.
     */
    private async priceStep(
        definition: RewardDefinition,
        stepCycle: StepCycle,
        refereeGroupId: string,
        merchantToken: Address | undefined,
        row: AssetLogSelect
    ): Promise<number | null> {
        const { paidAt, interactionLogId, currency } = stepCycle.cycle;
        const result = await this.rewardCalculator.calculate(
            row.tokenAddress
                ? { ...definition, token: row.tokenAddress }
                : definition,
            {
                purchase: {
                    orderId: interactionLogId,
                    amount: roundAmount(stepCycle.cycleAmount),
                    currency,
                    items: [],
                },
                user: { identityGroupId: refereeGroupId, walletAddress: null },
                time: {
                    dayOfWeek: paidAt.getUTCDay(),
                    hourOfDay: paidAt.getUTCHours(),
                    date: paidAt.toISOString().split("T")[0],
                    timestamp: Math.floor(paidAt.getTime() / 1000),
                },
            },
            merchantToken
        );
        if (result.success) return result.amount;
        if ("defer" in result) throw planDeferral();
        log.warn(
            { rowId: row.id, error: result.error },
            "Plan step kept at its estimate: cycle not priceable"
        );
        return null;
    }

    /**
     * Falls are given back and rises reserved in the sync's own transaction,
     * so a rollback undoes both. Rises are one consumption for the campaign; a
     * short budget falls back to row by row, so only the rises that do not fit
     * keep their estimate. A closed campaign takes no new rise.
     */
    private async reserveDeltas(
        tx: PgTx,
        campaignId: string,
        changes: { row: AssetLogSelect; delta: number }[],
        spendOpen: boolean
    ): Promise<Set<string>> {
        const approved = new Set<string>();
        const rises = [];
        const falls: BudgetRelease[] = [];
        for (const { row, delta } of changes) {
            if (delta < 0) {
                falls.push({
                    amount: roundAmount(-delta),
                    reservedAt: row.createdAt,
                });
                approved.add(row.id);
            } else {
                rises.push({ row, delta });
            }
        }
        if (falls.length > 0) {
            await this.campaignRuleRepository.restoreBudget(
                campaignId,
                falls,
                tx
            );
        }
        if (rises.length === 0 || !spendOpen) return approved;

        const total = roundAmount(
            rises.reduce((sum, rise) => sum + rise.delta, 0)
        );
        const all = await this.campaignRuleRepository.consumeBudget(
            campaignId,
            total,
            tx
        );
        if (all.success) {
            for (const { row } of rises) approved.add(row.id);
            return approved;
        }
        for (const { row, delta } of rises) {
            const one = await this.campaignRuleRepository.consumeBudget(
                campaignId,
                delta,
                tx
            );
            if (!one.success) {
                log.warn(
                    { rowId: row.id, delta },
                    "Plan step kept at its estimate: campaign budget is short"
                );
                continue;
            }
            approved.add(row.id);
        }
        return approved;
    }

    /** One push per recipient and sync, however many steps unlocked. */
    private async announceUnlocks(
        merchantId: string,
        released: AssetLogSelect[]
    ): Promise<void> {
        if (released.length === 0) return;
        try {
            const byRecipient = new Map<string, AssetLogSelect[]>();
            for (const row of released) {
                const key = `${row.identityGroupId}:${row.recipientType}`;
                byRecipient.set(key, [...(byRecipient.get(key) ?? []), row]);
            }

            const notifications = [];
            for (const group of byRecipient.values()) {
                const [first] = group;
                if (!first) continue;
                const wallet =
                    await this.identityOrchestrator.getWalletForGroup(
                        first.identityGroupId
                    );
                if (!wallet) continue;
                notifications.push({
                    wallets: [wallet],
                    merchantId,
                    rewardCount: group.length,
                    eurAmount: await this.eurTotal(group),
                });
            }
            if (notifications.length > 0) {
                eventEmitter.emit("notification", {
                    type: "reward_step_unlocked",
                    notifications,
                });
            }
        } catch (error) {
            log.warn({ error }, "Failed to announce unlocked plan steps");
        }
    }

    private async eurTotal(
        rows: AssetLogSelect[]
    ): Promise<number | undefined> {
        let total = 0;
        for (const row of rows) {
            if (!row.tokenAddress) return undefined;
            const price = await this.pricingRepository.getTokenPrice({
                token: row.tokenAddress,
            });
            if (!price) return undefined;
            total += Number(row.amount) * price.eur;
        }
        return Math.round(total * 100) / 100;
    }
}
