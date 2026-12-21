import {
    and,
    eq,
    inArray,
    isNotNull,
    isNull,
    notExists,
    or,
    sql,
} from "drizzle-orm";
import {
    db,
    type PgRunner,
} from "../../../infrastructure/persistence/postgres";
import {
    assetLogsTable,
    type InteractionLogInsert,
    type InteractionLogSelect,
    interactionLogsTable,
} from "../db/schema";
import { interactionTypes, PLAN_ROW_STATUSES } from "../schemas";
import type {
    CreateReferralLinkPayload,
    InteractionSubscription,
    InteractionType,
    PurchasePayload,
} from "../types";
import { purchaseExternalEventId } from "../utils";

/** One paid billing cycle of a subscriber, from the interaction ledger. */
export type SubscriptionCycle = {
    interactionLogId: string;
    kind: "checkout" | "renewal";
    paidAt: Date;
    cyclesCovered: number;
    merchandiseAmount: number;
    currency: string;
};

/** Handled as a plain purchase, and nothing was earned for it: no row of any status. */
function isUnrewardedPlainPurchase() {
    return and(
        sql`${interactionLogsTable.payload}->'subscription' is null`,
        notExists(
            db
                .select({ id: assetLogsTable.id })
                .from(assetLogsTable)
                .where(
                    eq(assetLogsTable.interactionLogId, interactionLogsTable.id)
                )
        )
    );
}

export class InteractionLogRepository {
    async createIdempotent(
        log: InteractionLogInsert & { externalEventId: string }
    ): Promise<InteractionLogSelect | null> {
        const [result] = await db
            .insert(interactionLogsTable)
            .values(log)
            .onConflictDoNothing({
                target: [
                    interactionLogsTable.merchantId,
                    interactionLogsTable.type,
                    interactionLogsTable.externalEventId,
                ],
            })
            .returning();
        return result ?? null;
    }

    async existsByExternalEvent(params: {
        merchantId: string;
        type: InteractionType;
        externalEventId: string;
    }): Promise<boolean> {
        const [row] = await db
            .select({ id: interactionLogsTable.id })
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.merchantId, params.merchantId),
                    eq(interactionLogsTable.type, params.type),
                    eq(
                        interactionLogsTable.externalEventId,
                        params.externalEventId
                    )
                )
            )
            .limit(1);
        return row !== undefined;
    }

    /** Interactions still waiting on a subscription answer are left out: resolving one wakes the cron. */
    async findUnprocessedForRewards({
        limit,
    }: {
        limit: number;
    }): Promise<InteractionLogSelect[]> {
        const conditions = [
            isNull(interactionLogsTable.processedAt),
            isNull(interactionLogsTable.cancelledAt),
            isNotNull(interactionLogsTable.identityGroupId),
            sql`${interactionLogsTable.payload}->'subscription'->>'state' is distinct from 'pending'`,
        ];

        return db
            .select()
            .from(interactionLogsTable)
            .where(and(...conditions))
            .orderBy(interactionLogsTable.createdAt)
            .limit(limit);
    }

    async hasPurchaseForGroup(identityGroupId: string): Promise<boolean> {
        const [row] = await db
            .select({ id: interactionLogsTable.id })
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.identityGroupId, identityGroupId),
                    eq(interactionLogsTable.type, interactionTypes.purchase)
                )
            )
            .limit(1);
        return row !== undefined;
    }

    async getTypesByIds(ids: string[]): Promise<Map<string, InteractionType>> {
        if (ids.length === 0) return new Map();

        const rows = await db
            .select({
                id: interactionLogsTable.id,
                type: interactionLogsTable.type,
            })
            .from(interactionLogsTable)
            .where(inArray(interactionLogsTable.id, ids));

        return new Map(rows.map((r) => [r.id, r.type]));
    }

    /**
     * Find create_referral_link interactions matching the given sharing timestamps
     * for a specific identity group and merchant.
     *
     * Uses B-tree expression index on (payload->>'sharingTimestamp')::int.
     *
     * Returns a map of sharingTimestamp → CreateReferralLinkPayload.
     */
    async findSharingInteractionsByTimestamps(params: {
        identityGroupId: string;
        merchantId: string;
        sharingTimestamps: number[];
    }): Promise<Map<number, CreateReferralLinkPayload>> {
        if (params.sharingTimestamps.length === 0) return new Map();

        const result = new Map<number, CreateReferralLinkPayload>();

        const rows = await db
            .select({
                payload: interactionLogsTable.payload,
            })
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.type, "create_referral_link"),
                    eq(
                        interactionLogsTable.identityGroupId,
                        params.identityGroupId
                    ),
                    eq(interactionLogsTable.merchantId, params.merchantId),
                    inArray(
                        sql`(${interactionLogsTable.payload}->>'sharingTimestamp')::int`,
                        params.sharingTimestamps
                    )
                )
            );

        for (const row of rows) {
            const payload = row.payload as CreateReferralLinkPayload;
            if (payload.sharingTimestamp) {
                result.set(payload.sharingTimestamp, payload);
            }
        }

        return result;
    }

    /**
     * Atomically void the purchase interaction tied to an external order id
     * (e.g. when its underlying purchase is refunded/cancelled). The unique
     * `(merchantId, type, externalEventId)` index guarantees at most one row.
     *
     * Returns the affected interaction (now `cancelled_at` set), or `null` when
     * no matching interaction exists OR it was already cancelled. The caller
     * uses the returned id to cascade the cancellation to any pending rewards.
     *
     * The single UPDATE acquires a row lock that serializes against the cron's
     * `SELECT ... FOR UPDATE` in `BatchRewardOrchestrator`, so a concurrent
     * reward calculation is forced to either commit before this update
     * proceeds (then the caller cancels the freshly-inserted pending rewards)
     * or be skipped entirely once the row is marked cancelled.
     */
    async cancelPurchaseInteractionByExternalId(params: {
        merchantId: string;
        externalId: string;
    }): Promise<InteractionLogSelect | null> {
        const [row] = await db
            .update(interactionLogsTable)
            .set({ cancelledAt: new Date() })
            .where(
                and(
                    eq(interactionLogsTable.merchantId, params.merchantId),
                    eq(interactionLogsTable.type, "purchase"),
                    eq(
                        interactionLogsTable.externalEventId,
                        purchaseExternalEventId(params.externalId)
                    ),
                    isNull(interactionLogsTable.cancelledAt)
                )
            )
            .returning();
        return row ?? null;
    }

    async findPurchaseByExternalId(params: {
        merchantId: string;
        externalId: string;
    }): Promise<InteractionLogSelect | null> {
        const [row] = await db
            .select()
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.merchantId, params.merchantId),
                    eq(interactionLogsTable.type, "purchase"),
                    eq(
                        interactionLogsTable.externalEventId,
                        purchaseExternalEventId(params.externalId)
                    )
                )
            )
            .limit(1);
        return row ?? null;
    }

    /**
     * Rewrites the subscription block of a purchase interaction not processed
     * yet; `null` drops it so the order proceeds as a plain purchase. A block is
     * dated at `orderedAt`: cycles are ordered by `created_at`. `close` marks it
     * processed with no reward; `reopen` also takes an interaction processed as
     * a plain purchase that earned nothing.
     */
    async setPurchaseSubscription(
        interactionLogId: string,
        subscription: InteractionSubscription | null,
        options: {
            close?: boolean;
            reopen?: boolean;
            orderedAt?: Date | null;
            runner?: PgRunner;
        } = {}
    ): Promise<boolean> {
        const payload = subscription
            ? sql`jsonb_set(${interactionLogsTable.payload}, '{subscription}', ${JSON.stringify(subscription)}::jsonb)`
            : sql`${interactionLogsTable.payload} - 'subscription'`;
        const unprocessed = isNull(interactionLogsTable.processedAt);
        const rows = await (options.runner ?? db)
            .update(interactionLogsTable)
            .set({
                payload,
                ...(options.reopen ? { processedAt: null } : {}),
                ...(options.close ? { processedAt: new Date() } : {}),
                ...(subscription && options.orderedAt
                    ? { createdAt: options.orderedAt }
                    : {}),
            })
            .where(
                and(
                    eq(interactionLogsTable.id, interactionLogId),
                    options.reopen
                        ? or(unprocessed, isUnrewardedPlainPurchase())
                        : unprocessed
                )
            )
            .returning({ id: interactionLogsTable.id });
        return rows.length > 0;
    }

    /** Closes an unprocessed interaction that still belongs to the group; false once a merge moved it elsewhere. */
    async markProcessedForGroup(
        interactionLogId: string,
        identityGroupId: string
    ): Promise<boolean> {
        const rows = await db
            .update(interactionLogsTable)
            .set({ processedAt: new Date() })
            .where(
                and(
                    eq(interactionLogsTable.id, interactionLogId),
                    eq(interactionLogsTable.identityGroupId, identityGroupId),
                    isNull(interactionLogsTable.processedAt)
                )
            )
            .returning({ id: interactionLogsTable.id });
        return rows.length > 0;
    }

    /**
     * Reopens the checkouts anchoring the group's subscription plans, so the
     * reward cron syncs each plan once an identity merge has committed. Only
     * checkouts of a plan that exists are reopened, so none is evaluated as a
     * new purchase. Returns how many were reopened.
     */
    async reopenPlanCheckouts(
        identityGroupId: string,
        runner: PgRunner = db
    ): Promise<number> {
        const reopened = await runner
            .update(interactionLogsTable)
            .set({ processedAt: null })
            .where(
                and(
                    eq(interactionLogsTable.identityGroupId, identityGroupId),
                    isNotNull(interactionLogsTable.processedAt),
                    isNull(interactionLogsTable.cancelledAt),
                    inArray(
                        interactionLogsTable.id,
                        runner
                            .select({ id: assetLogsTable.interactionLogId })
                            .from(assetLogsTable)
                            .where(
                                and(
                                    isNotNull(assetLogsTable.planStep),
                                    inArray(
                                        assetLogsTable.status,
                                        PLAN_ROW_STATUSES
                                    )
                                )
                            )
                    )
                )
            )
            .returning({ id: interactionLogsTable.id });
        return reopened.length;
    }

    /**
     * The referee's counted, uncancelled subscription cycles at a merchant,
     * oldest first; `includeCancelledId` keeps one cancelled cycle in the list.
     */
    async findCountedCycles(
        merchantId: string,
        identityGroupId: string,
        runner: PgRunner = db,
        includeCancelledId?: string
    ): Promise<SubscriptionCycle[]> {
        const rows = await runner
            .select({
                id: interactionLogsTable.id,
                createdAt: interactionLogsTable.createdAt,
                subscription: sql<
                    PurchasePayload["subscription"]
                >`${interactionLogsTable.payload}->'subscription'`,
                currency: sql<
                    PurchasePayload["currency"]
                >`${interactionLogsTable.payload}->>'currency'`,
            })
            .from(interactionLogsTable)
            .where(
                and(
                    eq(interactionLogsTable.merchantId, merchantId),
                    eq(interactionLogsTable.identityGroupId, identityGroupId),
                    eq(interactionLogsTable.type, "purchase"),
                    includeCancelledId
                        ? or(
                              isNull(interactionLogsTable.cancelledAt),
                              eq(interactionLogsTable.id, includeCancelledId)
                          )
                        : isNull(interactionLogsTable.cancelledAt),
                    sql`${interactionLogsTable.payload}->'subscription'->>'counted' = 'true'`
                )
            )
            .orderBy(interactionLogsTable.createdAt);

        return rows.flatMap((row) => {
            const { subscription } = row;
            if (subscription?.state !== "resolved") return [];
            return [
                {
                    interactionLogId: row.id,
                    kind: subscription.kind,
                    paidAt: row.createdAt,
                    cyclesCovered: subscription.cyclesCovered,
                    merchandiseAmount: subscription.merchandiseAmount,
                    currency: row.currency,
                },
            ];
        });
    }
}
