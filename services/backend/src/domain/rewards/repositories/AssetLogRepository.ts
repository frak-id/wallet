import {
    type AnyColumn,
    and,
    desc,
    eq,
    exists,
    gt,
    gte,
    inArray,
    isNotNull,
    isNull,
    lt,
    lte,
    notExists,
    or,
    type SQL,
    sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Address, Hex } from "viem";
import {
    db,
    type PgRunner,
} from "../../../infrastructure/persistence/postgres";

import { identityNodesTable } from "../../identity/db/schema";
import { merchantsTable } from "../../merchant/db/schema";
import { RewardConfig } from "../config";
import {
    type AssetLogInsert,
    type AssetLogSelect,
    assetLogsTable,
    interactionLogsTable,
    unearnedPlanStep,
} from "../db/schema";
import type { MerchantRewardRow } from "../rewardSummary";
import { LIVE_ASSET_STATUSES, PLAN_ROW_STATUSES } from "../schemas";
import type {
    AssetStatus,
    CancellationReason,
    CreateAssetLogParams,
    DetailedAssetLog,
} from "../types";

const DEFAULT_EXPIRATION_DAYS = 90;

const rivalStepOne = alias(assetLogsTable, "rival_step_one");

const liveRank = (status: AnyColumn) =>
    sql`(CASE WHEN ${inArray(status, LIVE_ASSET_STATUSES)} THEN 1 ELSE 0 END)`;

// A subscription plan is one reward as far as the per-user caps go; a re-armed
// step 1 counts once, through its live row, else its latest.
const firstStepOnly = () =>
    and(
        sql`(${assetLogsTable.planStep} IS NULL OR ${assetLogsTable.planStep} = 1)`,
        notExists(
            db
                .select({ id: rivalStepOne.id })
                .from(rivalStepOne)
                .where(
                    and(
                        eq(rivalStepOne.planStep, 1),
                        eq(
                            rivalStepOne.interactionLogId,
                            assetLogsTable.interactionLogId
                        ),
                        eq(
                            rivalStepOne.campaignRuleId,
                            assetLogsTable.campaignRuleId
                        ),
                        eq(
                            rivalStepOne.recipientType,
                            assetLogsTable.recipientType
                        ),
                        sql`(${liveRank(rivalStepOne.status)}, ${rivalStepOne.createdAt}, ${rivalStepOne.id}) > (${liveRank(assetLogsTable.status)}, ${assetLogsTable.createdAt}, ${assetLogsTable.id})`
                    )
                )
        )
    );
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Hard cap on the per-row annex fetch (`findByMerchantAndDateRange`) — the
 * monthly-bill PDF annex renders at most this many rows. Totals/counts are
 * computed by grouped SQL (`sumSettledByToken` /
 * `countSettledByMerchantAndDateRange`) and stay exact past the cap; only
 * the per-row listing truncates.
 */
export const ANNEX_MAX_ROWS = 5000;

/**
 * The narrow projection the monthly-bill annex needs — never `SELECT *`:
 * a high-volume month would otherwise pull every settled reward row's full
 * width into memory per (merchant, month).
 */
export type AnnexAssetLogRow = {
    amount: string;
    tokenAddress: Address | null;
    settledAt: Date | null;
    onchainTxHash: Hex | null;
};

export type PayoutStateRow = {
    id: string;
    status: AssetStatus;
    amount: string;
    tokenAddress: Address | null;
    txHash: Hex | null;
    statusChangedAt: Date;
    settledAt: Date | null;
    expiresAt: Date | null;
    lastError: string | null;
};

type OwedBucket = { amount: string; count: number };

export type OwedByBankRow = {
    merchantId: string;
    tokenAddress: Address;
    due: OwedBucket;
    depleted: OwedBucket;
    processing: OwedBucket;
    later: OwedBucket;
};

export type PromotionSpendRow = {
    promotionId: string;
    rewards: number;
    owed: number;
    paid: number;
    voided: number;
};

/** A reward moved to `cancelled`/`expired`, with what to give back to its budget. */
export type TerminatedReward = {
    id: string;
    campaignRuleId: string | null;
    promotionId: string | null;
    amount: string;
    /** When its campaign budget was reserved. */
    createdAt: Date;
};

export class AssetLogRepository {
    /**
     * The claim window opens when the lockup ends: counted from creation, a
     * lockup as long as the window expires the reward before it can settle.
     */
    private calculateExpiresAt(
        availableAt: Date | null,
        expirationDays?: number
    ): Date {
        const days =
            expirationDays && expirationDays > 0
                ? expirationDays
                : DEFAULT_EXPIRATION_DAYS;
        const opensAt = availableAt?.getTime() ?? Date.now();
        return new Date(opensAt + days * MS_PER_DAY);
    }

    /**
     * Compute the timestamp at which a locked reward becomes claimable.
     * Returns `null` when the reward should be available immediately.
     */
    private calculateAvailableAt(lockupSeconds?: number): Date | null {
        if (!lockupSeconds || lockupSeconds <= 0) return null;
        return new Date(Date.now() + lockupSeconds * 1000);
    }

    /**
     * Pure mapping from public reward params to the row shape we persist.
     * Exposed so callers running inside a transaction (e.g.
     * `BatchRewardOrchestrator.processSingleInteraction`) can reuse the same
     * derivation rules — expirations, lockup `available_at`.
     */
    buildInserts(params: CreateAssetLogParams[]): AssetLogInsert[] {
        return params.map((p) => {
            const availableAt = this.calculateAvailableAt(p.lockupSeconds);
            return {
                identityGroupId: p.identityGroupId,
                merchantId: p.merchantId,
                campaignRuleId: p.campaignRuleId,
                promotionId: p.promotionId,
                assetType: p.assetType,
                amount: p.amount.toString(),
                tokenAddress: p.tokenAddress,
                recipientType: p.recipientType,
                recipientWallet: p.recipientWallet,
                chainDepth: p.chainDepth,
                referralLinkId: p.referralLinkId,
                interactionLogId: p.interactionLogId,
                status: "pending" as const,
                statusChangedAt: new Date(),
                expiresAt: this.calculateExpiresAt(
                    availableAt,
                    p.expirationDays
                ),
                availableAt,
                heldAt: p.held ? new Date() : undefined,
                planStep: p.planStep,
            };
        });
    }

    /** A game prize: payable at once, tied to no campaign rule nor interaction. */
    async createWinnerPayout(
        params: {
            identityGroupId: string;
            merchantId: string;
            amount: number;
            tokenAddress: Address;
        },
        runner: PgRunner = db
    ): Promise<string> {
        const now = new Date();
        const [created] = await runner
            .insert(assetLogsTable)
            .values({
                identityGroupId: params.identityGroupId,
                merchantId: params.merchantId,
                assetType: "token",
                amount: params.amount.toString(),
                tokenAddress: params.tokenAddress,
                recipientType: "winner",
                status: "pending",
                statusChangedAt: now,
                expiresAt: this.calculateExpiresAt(null),
            })
            .returning({ id: assetLogsTable.id });
        if (!created) throw new Error("Failed to create the winner payout");
        return created.id;
    }

    async findOnchainTxHash(id: string): Promise<Hex | null> {
        const [row] = await db
            .select({ hash: assetLogsTable.onchainTxHash })
            .from(assetLogsTable)
            .where(eq(assetLogsTable.id, id))
            .limit(1);
        return row?.hash ?? null;
    }

    async findPayoutStates(ids: string[]): Promise<PayoutStateRow[]> {
        if (ids.length === 0) return [];
        return db
            .select({
                id: assetLogsTable.id,
                status: assetLogsTable.status,
                amount: assetLogsTable.amount,
                tokenAddress: assetLogsTable.tokenAddress,
                txHash: assetLogsTable.onchainTxHash,
                statusChangedAt: assetLogsTable.statusChangedAt,
                settledAt: assetLogsTable.settledAt,
                expiresAt: assetLogsTable.expiresAt,
                lastError: assetLogsTable.lastSettlementError,
            })
            .from(assetLogsTable)
            .where(inArray(assetLogsTable.id, ids));
    }

    /** What each promotion's boosts amount to, in the boost token: owed, paid and voided. */
    async sumByPromotion(promotionIds: string[]): Promise<PromotionSpendRow[]> {
        if (promotionIds.length === 0) return [];
        const bucket = (statuses: AssetStatus[]) =>
            sql<number>`coalesce(sum(${assetLogsTable.amount}) filter (where ${inArray(assetLogsTable.status, statuses)}), 0)`.mapWith(
                Number
            );
        return db
            .select({
                promotionId: sql<string>`${assetLogsTable.promotionId}`,
                rewards: sql<number>`(count(*) filter (where ${inArray(assetLogsTable.status, [...LIVE_ASSET_STATUSES])}))::int`,
                owed: bucket(["pending", "processing", "bank_depleted"]),
                paid: bucket(["settled"]),
                voided: bucket(["cancelled", "expired"]),
            })
            .from(assetLogsTable)
            .where(inArray(assetLogsTable.promotionId, promotionIds))
            .groupBy(assetLogsTable.promotionId);
    }

    /**
     * What every merchant paying from `bankAddress` still owes, per token, in human units.
     * `due` is what settlement would push now; `later` is held or still locked.
     */
    async sumOwedByBank(
        bankAddress: Address,
        now = new Date()
    ): Promise<OwedByBankRow[]> {
        const pending = sql`${assetLogsTable.status} = 'pending'`;
        // Never NULL, so `NOT deferred` keeps every row without a lockup.
        const deferred = sql`((${assetLogsTable.heldAt} IS NOT NULL AND ${assetLogsTable.releasedAt} IS NULL) OR (${assetLogsTable.availableAt} IS NOT NULL AND ${gt(assetLogsTable.availableAt, now)}))`;
        const bucket = (where: SQL) => ({
            amount: sql<string>`coalesce(sum(${assetLogsTable.amount}) filter (where ${where}), 0)::text`,
            count: sql<number>`(count(*) filter (where ${where}))::int`,
        });
        const rows = await db
            .select({
                merchantId: assetLogsTable.merchantId,
                tokenAddress: assetLogsTable.tokenAddress,
                due: bucket(sql`${pending} AND NOT ${deferred}`),
                depleted: bucket(
                    sql`${assetLogsTable.status} = 'bank_depleted'`
                ),
                processing: bucket(
                    sql`${assetLogsTable.status} = 'processing'`
                ),
                later: bucket(sql`${pending} AND ${deferred}`),
            })
            .from(assetLogsTable)
            .innerJoin(
                merchantsTable,
                eq(assetLogsTable.merchantId, merchantsTable.id)
            )
            .where(
                and(
                    eq(merchantsTable.bankAddress, bankAddress),
                    eq(assetLogsTable.assetType, "token"),
                    isNotNull(assetLogsTable.tokenAddress),
                    inArray(assetLogsTable.status, [
                        "pending",
                        "bank_depleted",
                        "processing",
                    ]),
                    or(
                        isNull(assetLogsTable.expiresAt),
                        gt(assetLogsTable.expiresAt, now)
                    )
                )
            )
            .groupBy(assetLogsTable.merchantId, assetLogsTable.tokenAddress);
        return rows.flatMap(({ tokenAddress, ...row }) =>
            tokenAddress ? [{ ...row, tokenAddress }] : []
        );
    }

    /**
     * Atomically claim rewards for settlement: lock eligible rows with
     * `FOR UPDATE SKIP LOCKED` and flip them to `processing` in the SAME
     * transaction. The lock must live inside a transaction — a bare autocommit
     * `SELECT ... FOR UPDATE SKIP LOCKED` releases it before the on-chain push,
     * letting two replicas claim and double-pay the same rows. Once committed
     * the rows are no longer `pending`, so a concurrent run cannot re-pick them.
     *
     * Only `pending` rows are claimed. `bank_depleted` rewards are requeued to
     * `pending` out-of-band by the requeue-depleted cron once their bank can
     * pay again, keeping this hot path from re-checking dead banks every run.
     *
     * Rows whose identity group has no active wallet node yet are NOT claimed
     * (the `exists` gate below): fingerprint-only referrers earn rewards before
     * ever linking a wallet (a designed flow — see `ArrivalHandler`), and there
     * is nothing to settle until that wallet exists. Gating here — rather than
     * claiming then reverting — keeps such rows `pending` without churning or
     * spending an attempt, so they settle the moment the wallet appears instead
     * of burning `maxAttempts` and forfeiting owed rewards at expiry. The
     * predicate mirrors `IdentityRepository.getWalletForGroup` (a `wallet` node
     * that is not soft-unlinked).
     *
     * `settlementAttempts` is intentionally not bumped here; only an actual
     * on-chain push (`markSettlementProcessing`) spends an attempt, so rows
     * skipped before the push are recovered by `reconcileStuckSettlements`.
     */
    async claimPendingForSettlement(limit: number): Promise<AssetLogSelect[]> {
        const now = new Date();

        return db.transaction(async (tx) => {
            const lockable = tx
                .select({ id: assetLogsTable.id })
                .from(assetLogsTable)
                .where(
                    and(
                        eq(assetLogsTable.status, "pending"),
                        eq(assetLogsTable.assetType, "token"),
                        lt(
                            assetLogsTable.settlementAttempts,
                            RewardConfig.settlement.maxAttempts
                        ),
                        or(
                            isNull(assetLogsTable.expiresAt),
                            gt(assetLogsTable.expiresAt, now)
                        ),
                        // Exclude rewards still inside their lockup window.
                        or(
                            isNull(assetLogsTable.availableAt),
                            lte(assetLogsTable.availableAt, now)
                        ),
                        or(
                            isNull(assetLogsTable.heldAt),
                            isNotNull(assetLogsTable.releasedAt)
                        ),
                        // Gate on an active wallet node (see method doc).
                        exists(
                            tx
                                .select({ one: sql`1` })
                                .from(identityNodesTable)
                                .where(
                                    and(
                                        eq(
                                            identityNodesTable.groupId,
                                            assetLogsTable.identityGroupId
                                        ),
                                        eq(
                                            identityNodesTable.identityType,
                                            "wallet"
                                        ),
                                        isNull(identityNodesTable.unlinkedAt)
                                    )
                                )
                        )
                    )
                )
                .orderBy(assetLogsTable.createdAt)
                .for("update", { skipLocked: true });

            const locked = await lockable.limit(limit);

            if (locked.length === 0) return [];

            return tx
                .update(assetLogsTable)
                .set({ status: "processing", statusChangedAt: now })
                .where(
                    inArray(
                        assetLogsTable.id,
                        locked.map((row) => row.id)
                    )
                )
                .returning();
        });
    }

    /**
     * Smallest still-owed amount per (merchant, token) across all
     * `bank_depleted` rewards. Drives the requeue cron: comparing a bank's
     * live balance against this minimum tells whether *any* depleted reward
     * for that token could settle, so a requeue is never pure churn. `amount`
     * is human units (numeric); the caller converts to wei via the token's
     * decimals.
     */
    async findDepletedAmountsByMerchantAndToken(): Promise<
        { merchantId: string; tokenAddress: Address; minAmount: string }[]
    > {
        const rows = await db
            .select({
                merchantId: assetLogsTable.merchantId,
                tokenAddress: assetLogsTable.tokenAddress,
                minAmount: sql<string>`min(${assetLogsTable.amount})`,
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.status, "bank_depleted"),
                    eq(assetLogsTable.assetType, "token"),
                    isNotNull(assetLogsTable.tokenAddress)
                )
            )
            .groupBy(assetLogsTable.merchantId, assetLogsTable.tokenAddress);

        return rows as {
            merchantId: string;
            tokenAddress: Address;
            minAmount: string;
        }[];
    }

    /**
     * Flip `bank_depleted` rewards back to `pending` for the given
     * (merchant, token) pairs once their bank can pay again. Idempotent across
     * replicas: the `status = 'bank_depleted'` guard means a row already
     * requeued by a concurrent run is simply not matched again.
     */
    async requeueDepletedToPending(
        groups: { merchantId: string; tokenAddress: Address }[]
    ): Promise<number> {
        if (groups.length === 0) return 0;

        const results = await db
            .update(assetLogsTable)
            .set({ status: "pending", statusChangedAt: new Date() })
            .where(
                and(
                    eq(assetLogsTable.status, "bank_depleted"),
                    or(
                        ...groups.map((group) =>
                            and(
                                eq(assetLogsTable.merchantId, group.merchantId),
                                eq(
                                    assetLogsTable.tokenAddress,
                                    group.tokenAddress
                                )
                            )
                        )
                    )
                )
            )
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    /**
     * Release held rewards. Each stays unpaid until its `availableAt` (if
     * later) and payable for at least `graceMs` after that. A reward already
     * past its expiry stays expired. `planCycleId` records the paid cycle a
     * plan step is released for.
     */
    async releaseHeld(
        items: {
            id: string;
            availableAt: Date | null;
            planCycleId?: string;
        }[],
        graceMs: number,
        runner: PgRunner = db
    ): Promise<string[]> {
        if (items.length === 0) return [];

        const now = new Date();
        const rows = JSON.stringify(
            items.map(({ id, availableAt, planCycleId }) => ({
                id,
                ready_at: availableAt,
                cycle_id: planCycleId ?? null,
            }))
        );
        const opensAt = sql`GREATEST(${assetLogsTable.availableAt}, v.ready_at)`;
        const results = await runner
            .update(assetLogsTable)
            .set({
                releasedAt: now,
                planCycleId: sql`v.cycle_id`,
                availableAt: opensAt,
                expiresAt: sql`GREATEST(${assetLogsTable.expiresAt}, GREATEST(${opensAt}, ${now.toISOString()}::timestamp) + ${graceMs} * interval '1 millisecond')`,
            })
            .from(
                sql`jsonb_to_recordset(${rows}::jsonb) AS v(id uuid, ready_at timestamp, cycle_id uuid)`
            )
            .where(
                and(
                    eq(assetLogsTable.id, sql`v.id`),
                    isNotNull(assetLogsTable.heldAt),
                    isNull(assetLogsTable.releasedAt),
                    inArray(assetLogsTable.status, [
                        "pending",
                        "bank_depleted",
                    ]),
                    gt(assetLogsTable.expiresAt, now)
                )
            )
            .returning({ id: assetLogsTable.id });

        return results.map(({ id }) => id);
    }

    /** Hold released rewards again, as long as they are not being paid. */
    async reholdReleased(
        ids: string[],
        runner: PgRunner = db
    ): Promise<number> {
        if (ids.length === 0) return 0;

        const results = await runner
            .update(assetLogsTable)
            .set({ releasedAt: null, planCycleId: null, heldAt: new Date() })
            .where(
                and(
                    inArray(assetLogsTable.id, ids),
                    isNotNull(assetLogsTable.heldAt),
                    isNotNull(assetLogsTable.releasedAt),
                    inArray(assetLogsTable.status, ["pending", "bank_depleted"])
                )
            )
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    /**
     * Atomically move every still-owed reward tied to the given interaction
     * logs to a terminal non-settled state and record the reason. Used by the
     * refund flow to cancel rewards triggered by a now-refunded purchase.
     *
     * Both `pending` and `bank_depleted` rows are voided: neither has paid out
     * on-chain, and `bank_depleted` is only a soft retry marker (a later run
     * can still settle it once the bank refills), so skipping it would let a
     * refunded purchase pay out after a refill.
     *
     * Skipped rows:
     *  - rewards in `processing`/`settled` (already pushed on-chain — must not
     *    be flipped from underneath the transaction);
     *  - rewards tied to neither a campaign (deleted) nor a promotion.
     *
     * Single SQL round-trip; eliminates the find-then-update race window.
     */
    async cancelPendingByInteractionLogs(
        interactionLogIds: string[],
        reason: CancellationReason
    ): Promise<TerminatedReward[]> {
        if (interactionLogIds.length === 0) return [];

        const now = new Date();
        const status: AssetStatus =
            reason === "expired" ? "expired" : "cancelled";

        const rows = await db
            .update(assetLogsTable)
            .set({
                status,
                statusChangedAt: now,
                cancelledAt: now,
                cancellationReason: reason,
            })
            .where(
                and(
                    inArray(assetLogsTable.interactionLogId, interactionLogIds),
                    inArray(assetLogsTable.status, [
                        "pending",
                        "bank_depleted",
                    ]),
                    or(
                        isNotNull(assetLogsTable.campaignRuleId),
                        isNotNull(assetLogsTable.promotionId)
                    )
                )
            )
            .returning({
                id: assetLogsTable.id,
                campaignRuleId: assetLogsTable.campaignRuleId,
                promotionId: assetLogsTable.promotionId,
                amount: assetLogsTable.amount,
                createdAt: assetLogsTable.createdAt,
            });

        return rows;
    }

    async updateStatusBatch(
        ids: string[],
        status: AssetStatus,
        onchainData?: { txHash: Hex; blockNumber: bigint }
    ): Promise<number> {
        if (ids.length === 0) return 0;

        const now = new Date();
        const updateData: Partial<AssetLogInsert> = {
            status,
            statusChangedAt: now,
        };

        if (status === "settled") {
            updateData.settledAt = now;
        }

        if (onchainData) {
            updateData.onchainTxHash = onchainData.txHash;
            updateData.onchainBlock = onchainData.blockNumber;
        }

        const results = await db
            .update(assetLogsTable)
            .set(updateData)
            .where(inArray(assetLogsTable.id, ids))
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    async markSettlementProcessing(ids: string[]): Promise<number> {
        if (ids.length === 0) return 0;

        const results = await db
            .update(assetLogsTable)
            .set({
                status: "processing",
                statusChangedAt: new Date(),
                settlementAttempts: sql`${assetLogsTable.settlementAttempts} + 1`,
            })
            .where(inArray(assetLogsTable.id, ids))
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    /**
     * Stamp the broadcast tx hash on rows still `processing`, so a crash before
     * the settled-status write leaves enough state to reconcile against the
     * chain instead of re-sending.
     */
    async recordSettlementBroadcast(
        ids: string[],
        txHash: Hex
    ): Promise<number> {
        if (ids.length === 0) return 0;

        const results = await db
            .update(assetLogsTable)
            .set({ onchainTxHash: txHash })
            .where(inArray(assetLogsTable.id, ids))
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    async revertSettlementToPending(
        ids: string[],
        error: string
    ): Promise<number> {
        if (ids.length === 0) return 0;

        const results = await db
            .update(assetLogsTable)
            .set({
                status: "pending",
                statusChangedAt: new Date(),
                lastSettlementError: error,
            })
            .where(inArray(assetLogsTable.id, ids))
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    /**
     * Revert claimed rows that were dropped before any on-chain push (no wallet,
     * missing bank/token/decimals) back to `pending`, AND spend an attempt.
     * Unlike `revertSettlementToPending` (used after a push, which already
     * counted its attempt via `markSettlementProcessing`), these rows never
     * reached the push, so without this bump they would be re-claimed every run
     * forever; the increment lets `maxAttempts` eventually retire them.
     */
    async bumpAttemptAndRevert(ids: string[], error: string): Promise<number> {
        if (ids.length === 0) return 0;

        const results = await db
            .update(assetLogsTable)
            .set({
                status: "pending",
                statusChangedAt: new Date(),
                settlementAttempts: sql`${assetLogsTable.settlementAttempts} + 1`,
                lastSettlementError: error,
            })
            .where(inArray(assetLogsTable.id, ids))
            .returning({ id: assetLogsTable.id });

        return results.length;
    }

    async findStuckProcessing(
        olderThanMinutes: number
    ): Promise<{ id: string; onchainTxHash: Hex | null }[]> {
        const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);

        return db
            .select({
                id: assetLogsTable.id,
                onchainTxHash: assetLogsTable.onchainTxHash,
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.status, "processing"),
                    lt(assetLogsTable.statusChangedAt, cutoff)
                )
            );
    }

    /**
     * Atomically expire every still-owed reward whose `expires_at` deadline
     * has passed. Both `pending` and `bank_depleted` rows qualify: a reward
     * stuck `bank_depleted` because the merchant never refilled the bank must
     * still reach a terminal state at its deadline instead of being re-checked
     * forever. Rewards whose campaign was deleted (`campaign_rule_id` is NULL)
     * are included too — otherwise they would linger forever, never settling
     * (past deadline) nor reaching a terminal state. Returns the affected rows
     * so the caller can restore the corresponding campaign budgets; rows with a
     * NULL `campaignRuleId` carry no budget to restore and are ignored by
     * `restoreBudgetsBatch`. Single SQL round-trip; no find-then-update race.
     */
    async expirePendingPastDeadline(): Promise<
        (TerminatedReward & {
            identityGroupId: string;
            planStep: number | null;
            releasedAt: Date | null;
        })[]
    > {
        const now = new Date();
        return db
            .update(assetLogsTable)
            .set({
                status: "expired",
                statusChangedAt: now,
                cancelledAt: now,
                cancellationReason: "expired",
            })
            .where(
                and(
                    inArray(assetLogsTable.status, [
                        "pending",
                        "bank_depleted",
                    ]),
                    isNotNull(assetLogsTable.expiresAt),
                    lt(assetLogsTable.expiresAt, now)
                )
            )
            .returning({
                id: assetLogsTable.id,
                campaignRuleId: assetLogsTable.campaignRuleId,
                promotionId: assetLogsTable.promotionId,
                amount: assetLogsTable.amount,
                createdAt: assetLogsTable.createdAt,
                identityGroupId: assetLogsTable.identityGroupId,
                planStep: assetLogsTable.planStep,
                releasedAt: assetLogsTable.releasedAt,
            });
    }

    /**
     * One entry per reward, a subscription plan counting once: its first step
     * stands for it, the rest come from {@link findPlanSteps}.
     */
    async findDetailedByIdentityGroup(
        identityGroupId: string,
        options?: { limit?: number; offset?: number }
    ): Promise<DetailedAssetLog[]> {
        return this.selectDetailed(
            and(
                eq(assetLogsTable.identityGroupId, identityGroupId),
                eq(assetLogsTable.assetType, "token"),
                isNotNull(assetLogsTable.tokenAddress),
                firstStepOnly()
            )
        )
            .orderBy(desc(assetLogsTable.createdAt))
            .limit(options?.limit ?? 500)
            .offset(options?.offset ?? 0);
    }

    /** Every step after the first of the plans the given first steps open. */
    async findPlanSteps(
        identityGroupId: string,
        interactionLogIds: string[]
    ): Promise<DetailedAssetLog[]> {
        if (interactionLogIds.length === 0) return [];
        return this.selectDetailed(
            and(
                eq(assetLogsTable.identityGroupId, identityGroupId),
                inArray(assetLogsTable.interactionLogId, interactionLogIds),
                gt(assetLogsTable.planStep, 1)
            )
        ).orderBy(assetLogsTable.planStep);
    }

    private selectDetailed(where: SQL | undefined) {
        return db
            .select({
                id: assetLogsTable.id,
                amount: assetLogsTable.amount,
                tokenAddress: assetLogsTable.tokenAddress,
                status: assetLogsTable.status,
                recipientType: assetLogsTable.recipientType,
                createdAt: assetLogsTable.createdAt,
                settledAt: assetLogsTable.settledAt,
                availableAt: assetLogsTable.availableAt,
                held: sql<boolean>`${assetLogsTable.heldAt} IS NOT NULL AND ${assetLogsTable.releasedAt} IS NULL`,
                planStep: assetLogsTable.planStep,
                campaignRuleId: assetLogsTable.campaignRuleId,
                interactionLogId: assetLogsTable.interactionLogId,
                cancellationReason: assetLogsTable.cancellationReason,
                onchainTxHash: assetLogsTable.onchainTxHash,
                interactionType: interactionLogsTable.type,
                interactionPayload: interactionLogsTable.payload,
                referralLinkId: assetLogsTable.referralLinkId,
                identityGroupId: assetLogsTable.identityGroupId,
                merchantId: merchantsTable.id,
                merchantName: merchantsTable.name,
                merchantDomain: merchantsTable.domain,
                merchantExplorerConfig: merchantsTable.explorerConfig,
            })
            .from(assetLogsTable)
            .leftJoin(
                interactionLogsTable,
                eq(assetLogsTable.interactionLogId, interactionLogsTable.id)
            )
            .innerJoin(
                merchantsTable,
                eq(assetLogsTable.merchantId, merchantsTable.id)
            )
            .where(where);
    }

    /** Per-token totals of the group's live rewards not on-chain yet: locked, pending, being pushed or waiting on funding, upcoming plan steps included. */
    async sumUnpaidByIdentityGroup(
        identityGroupId: string
    ): Promise<Array<{ tokenAddress: Address; total: string }>> {
        return db
            .select({
                tokenAddress: assetLogsTable.tokenAddress,
                total: sql<string>`COALESCE(SUM(${assetLogsTable.amount}), 0)`.mapWith(
                    String
                ),
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.identityGroupId, identityGroupId),
                    inArray(assetLogsTable.status, [
                        "pending",
                        "processing",
                        "bank_depleted",
                    ]),
                    isNotNull(assetLogsTable.tokenAddress)
                )
            )
            .groupBy(assetLogsTable.tokenAddress) as Promise<
            Array<{ tokenAddress: Address; total: string }>
        >;
    }

    /** The group's token rewards at one merchant that are unpaid or already settled, reserved plan steps left out. */
    async findSummaryRowsByIdentityGroupAndMerchant(
        identityGroupId: string,
        merchantId: string
    ): Promise<MerchantRewardRow[]> {
        const rows = await db
            .select({
                status: assetLogsTable.status,
                amount: assetLogsTable.amount,
                tokenAddress: assetLogsTable.tokenAddress,
                recipientType: assetLogsTable.recipientType,
                availableAt: assetLogsTable.availableAt,
                held: sql<boolean>`(${assetLogsTable.heldAt} IS NOT NULL AND ${assetLogsTable.releasedAt} IS NULL)`.mapWith(
                    Boolean
                ),
                expiresAt: assetLogsTable.expiresAt,
                planKey: sql<
                    string | null
                >`CASE WHEN ${assetLogsTable.planStep} IS NULL THEN NULL ELSE ${assetLogsTable.interactionLogId}::text || ':' || COALESCE(${assetLogsTable.campaignRuleId}::text, '') || ':' || ${assetLogsTable.recipientType} END`,
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.identityGroupId, identityGroupId),
                    eq(assetLogsTable.merchantId, merchantId),
                    sql`NOT ${unearnedPlanStep}`,
                    eq(assetLogsTable.assetType, "token"),
                    isNotNull(assetLogsTable.tokenAddress),
                    inArray(assetLogsTable.status, [
                        "pending",
                        "processing",
                        "bank_depleted",
                        "settled",
                    ])
                )
            );
        return rows.flatMap(({ tokenAddress, ...row }) =>
            tokenAddress ? [{ ...row, tokenAddress }] : []
        );
    }

    async countByIdentityGroup(identityGroupId: string): Promise<number> {
        const [result] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.identityGroupId, identityGroupId),
                    eq(assetLogsTable.assetType, "token"),
                    isNotNull(assetLogsTable.tokenAddress),
                    firstStepOnly()
                )
            );
        return result?.count ?? 0;
    }

    /**
     * Batched per-campaign referee counts (avoids N+1 in RuleEngineService).
     * Campaigns with no matching rows are absent; callers treat missing as 0.
     */
    async countByCampaignsAndUserAsReferee(
        campaignRuleIds: string[],
        identityGroupId: string
    ): Promise<Map<string, number>> {
        if (campaignRuleIds.length === 0) return new Map();

        const rows = await db
            .select({
                campaignRuleId: assetLogsTable.campaignRuleId,
                count: sql<number>`count(*)::int`,
            })
            .from(assetLogsTable)
            .where(
                and(
                    inArray(assetLogsTable.campaignRuleId, campaignRuleIds),
                    eq(assetLogsTable.identityGroupId, identityGroupId),
                    inArray(assetLogsTable.status, LIVE_ASSET_STATUSES),
                    eq(assetLogsTable.recipientType, "referee"),
                    firstStepOnly()
                )
            )
            .groupBy(assetLogsTable.campaignRuleId);

        const counts = new Map<string, number>();
        for (const row of rows) {
            if (row.campaignRuleId) counts.set(row.campaignRuleId, row.count);
        }
        return counts;
    }

    async countByMerchantAndUserAsReferee(
        merchantId: string,
        identityGroupId: string
    ): Promise<number> {
        return this.countAsRefereeWhere(
            eq(assetLogsTable.merchantId, merchantId),
            identityGroupId
        );
    }

    private async countAsRefereeWhere(
        scopeCondition: SQL,
        identityGroupId: string
    ): Promise<number> {
        const [result] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(assetLogsTable)
            .where(
                and(
                    scopeCondition,
                    eq(assetLogsTable.identityGroupId, identityGroupId),
                    inArray(assetLogsTable.status, LIVE_ASSET_STATUSES),
                    eq(assetLogsTable.recipientType, "referee"),
                    isNull(assetLogsTable.promotionId),
                    firstStepOnly()
                )
            );
        return result?.count ?? 0;
    }

    async hasLiveWelcomeBonus(
        identityGroupId: string,
        merchantId: string
    ): Promise<boolean> {
        const [row] = await db
            .select({ id: assetLogsTable.id })
            .from(assetLogsTable)
            .where(
                and(
                    this.liveWelcomeBonusOf(identityGroupId),
                    eq(assetLogsTable.merchantId, merchantId)
                )
            )
            .limit(1);
        return row !== undefined;
    }

    async findLiveWelcomeBonusMerchantIds(
        identityGroupId: string
    ): Promise<string[]> {
        const rows = await db
            .selectDistinct({ merchantId: assetLogsTable.merchantId })
            .from(assetLogsTable)
            .where(this.liveWelcomeBonusOf(identityGroupId));
        return rows.map((row) => row.merchantId);
    }

    private liveWelcomeBonusOf(identityGroupId: string): SQL | undefined {
        return and(
            eq(assetLogsTable.identityGroupId, identityGroupId),
            eq(assetLogsTable.recipientType, "welcome_bonus"),
            inArray(assetLogsTable.status, LIVE_ASSET_STATUSES),
            isNull(assetLogsTable.promotionId)
        );
    }

    /**
     * Sum of settled reward amounts for a merchant since a given instant,
     * each token's amount converted into a single target currency's unit via
     * the per-token `conversionFactors` map (target-currency-units per 1 token
     * unit). Settled-only — only actually-paid rewards reduce the campaign
     * bank. Returns a decimal string ("0" when
     * no rows match) to preserve numeric(36,18) precision; callers must use
     * decimal.js, never parseFloat.
     *
     * This is the withdraw-restitution sum (§4): the distributed ratio divides
     * this by the linked deposit's single-currency `netAmount`, so rewards in
     * *other* stablecoins must be converted into the deposit's currency first
     * — summing raw token amounts across currencies (as a naive `SUM(amount)`
     * would) inflates the ratio and under-restitutes VAT/fee. The conversion
     * is a SQL `CASE` over token addresses × factors (same pattern as
     * `orchestration/campaigns/rewards.ts` → `buildRewardsExpression`); the
     * deposit's own token carries factor `1` (exact 1:1), and tokens absent
     * from the map fall through to the `ELSE 0` branch (unpriced → contribute
     * nothing), never counted at their raw amount.
     *
     * `eq()` binds each key as bytea (carrying the column's `customHex`
     * encoder), so lowercase DB addresses and checksummed map keys compare
     * equal at the buffer level.
     */
    async sumSettledConvertedSince(
        merchantId: string,
        since: Date,
        conversionFactors: Map<Address, number>
    ): Promise<string> {
        if (conversionFactors.size === 0) return "0";

        const whenClauses: SQL[] = [];
        for (const [token, factor] of conversionFactors) {
            whenClauses.push(
                sql`WHEN ${eq(assetLogsTable.tokenAddress, token)} THEN ${assetLogsTable.amount}::NUMERIC * ${factor}`
            );
        }
        const convertedAmount = sql`CASE ${sql.join(whenClauses, sql` `)} ELSE 0 END`;

        const [result] = await db
            .select({
                total: sql<string>`COALESCE(SUM(${convertedAmount}), 0)`.mapWith(
                    String
                ),
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    eq(assetLogsTable.status, "settled"),
                    isNotNull(assetLogsTable.tokenAddress),
                    gte(assetLogsTable.settledAt, since)
                )
            );
        return result?.total ?? "0";
    }

    /**
     * Distinct settled reward token addresses for a merchant since a given
     * instant — the token set the withdraw-restitution conversion
     * (`sumSettledConvertedSince`) must price. Kept separate so the
     * orchestrator can build the conversion-factor map (it owns pricing)
     * before running the converted sum.
     */
    async distinctSettledTokensSince(
        merchantId: string,
        since: Date
    ): Promise<Address[]> {
        const rows = await db
            .selectDistinct({ tokenAddress: assetLogsTable.tokenAddress })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    eq(assetLogsTable.status, "settled"),
                    isNotNull(assetLogsTable.tokenAddress),
                    gte(assetLogsTable.settledAt, since)
                )
            );
        return rows
            .map((row) => row.tokenAddress)
            .filter((addr): addr is Address => addr !== null);
    }

    /**
     * Settled rewards for a merchant in a half-open window
     * `[start, end)` (the monthly-bill reward annex). Narrow projection
     * (annex columns only, `AnnexAssetLogRow`), no
     * joins, capped at `ANNEX_MAX_ROWS` — this is a per-row PDF listing, not
     * an aggregation input; totals/counts come from the grouped SQL sums and
     * `countSettledByMerchantAndDateRange`, which stay exact past the cap.
     * `opts.statuses` defaults to `['settled']` (only actually-paid rewards
     * are annex-worthy); `tokenAddress IS NOT NULL` excludes non-token asset
     * logs.
     */
    async findByMerchantAndDateRange(
        merchantId: string,
        start: Date,
        end: Date,
        opts?: { statuses?: AssetStatus[] }
    ): Promise<AnnexAssetLogRow[]> {
        return db
            .select({
                amount: assetLogsTable.amount,
                tokenAddress: assetLogsTable.tokenAddress,
                settledAt: assetLogsTable.settledAt,
                onchainTxHash: assetLogsTable.onchainTxHash,
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    gte(assetLogsTable.settledAt, start),
                    lt(assetLogsTable.settledAt, end),
                    inArray(
                        assetLogsTable.status,
                        opts?.statuses ?? ["settled"]
                    ),
                    isNotNull(assetLogsTable.tokenAddress)
                )
            )
            .orderBy(assetLogsTable.settledAt)
            .limit(ANNEX_MAX_ROWS);
    }

    /**
     * Exact settled-reward row count for the same filter set as
     * `findByMerchantAndDateRange` — the annex `rowCount` must stay accurate
     * even when the per-row fetch truncates at `ANNEX_MAX_ROWS` (and the
     * data-only cron path needs the count without fetching any rows).
     */
    async countSettledByMerchantAndDateRange(
        merchantId: string,
        start: Date,
        end: Date
    ): Promise<number> {
        const [result] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    gte(assetLogsTable.settledAt, start),
                    lt(assetLogsTable.settledAt, end),
                    eq(assetLogsTable.status, "settled"),
                    isNotNull(assetLogsTable.tokenAddress)
                )
            );
        return result?.count ?? 0;
    }

    /**
     * Settled reward totals grouped by token, either "before" a single
     * instant (ledger opening/closing balance) or within a half-open
     * `[start, end)` window (in-period movement) — monthly-bill fiat ledger
     * Settled-only, same rationale as
     * `sumSettledConvertedSince`. Callers map `tokenAddress` back to a
     * `Stablecoin` currency themselves (rewards store the token address, not
     * a currency code) and must use decimal.js on the returned strings,
     * never parseFloat.
     */
    async sumSettledByToken(
        merchantId: string,
        opts: { before: Date } | { start: Date; end: Date }
    ): Promise<Array<{ tokenAddress: Address; total: string }>> {
        const dateCondition =
            "before" in opts
                ? lt(assetLogsTable.settledAt, opts.before)
                : and(
                      gte(assetLogsTable.settledAt, opts.start),
                      lt(assetLogsTable.settledAt, opts.end)
                  );

        return db
            .select({
                tokenAddress: assetLogsTable.tokenAddress,
                total: sql<string>`COALESCE(SUM(${assetLogsTable.amount}), 0)`.mapWith(
                    String
                ),
            })
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    eq(assetLogsTable.status, "settled"),
                    isNotNull(assetLogsTable.tokenAddress),
                    dateCondition
                )
            )
            .groupBy(assetLogsTable.tokenAddress) as Promise<
            Array<{ tokenAddress: Address; total: string }>
        >;
    }

    /** Whether the referee already holds a plan at this merchant, whatever its state but a refund. */
    async hasPlan(
        merchantId: string,
        refereeGroupId: string
    ): Promise<boolean> {
        const [row] = await db
            .select({ id: assetLogsTable.id })
            .from(assetLogsTable)
            .innerJoin(
                interactionLogsTable,
                eq(assetLogsTable.interactionLogId, interactionLogsTable.id)
            )
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    eq(interactionLogsTable.identityGroupId, refereeGroupId),
                    isNotNull(assetLogsTable.planStep),
                    inArray(assetLogsTable.status, PLAN_ROW_STATUSES)
                )
            )
            .limit(1);
        return row !== undefined;
    }

    /** Every plan row of the referee at this merchant; `lock` takes the reconciler's row locks. */
    async findPlanRows(
        runner: PgRunner,
        merchantId: string,
        refereeGroupId: string,
        lock = false
    ): Promise<AssetLogSelect[]> {
        const checkouts = runner
            .select({ id: interactionLogsTable.id })
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.merchantId, merchantId),
                    eq(interactionLogsTable.identityGroupId, refereeGroupId)
                )
            );
        const query = runner
            .select()
            .from(assetLogsTable)
            .where(
                and(
                    eq(assetLogsTable.merchantId, merchantId),
                    isNotNull(assetLogsTable.planStep),
                    inArray(assetLogsTable.interactionLogId, checkouts)
                )
            )
            .orderBy(assetLogsTable.planStep, assetLogsTable.createdAt);
        return lock ? query.for("update", { of: assetLogsTable }) : query;
    }

    async insertPlanRows(
        runner: PgRunner,
        rows: AssetLogInsert[]
    ): Promise<AssetLogSelect[]> {
        if (rows.length === 0) return [];
        return runner.insert(assetLogsTable).values(rows).returning();
    }

    async updatePlanRowAmount(
        runner: PgRunner,
        id: string,
        amount: string
    ): Promise<void> {
        await runner
            .update(assetLogsTable)
            .set({ amount })
            .where(eq(assetLogsTable.id, id));
    }

    /** Pushes the expiry of held rows forward, never back. */
    async extendHeldExpiry(
        runner: PgRunner,
        ids: string[],
        expiresAt: Date
    ): Promise<void> {
        if (ids.length === 0) return;
        await runner
            .update(assetLogsTable)
            .set({
                expiresAt: sql`GREATEST(${assetLogsTable.expiresAt}, ${expiresAt.toISOString()}::timestamp)`,
            })
            .where(inArray(assetLogsTable.id, ids));
    }
}
