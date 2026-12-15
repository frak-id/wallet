import { db, type PgRunner } from "@backend-infrastructure";
import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { LRUCache } from "lru-cache";
import {
    type PromotionInsert,
    type PromotionSelect,
    promotionsTable,
} from "../db/schema";

// Interactions are rewarded minutes after they happen; a week covers a deferred retry.
const LIVE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const LIVE_CACHE_KEY = "live";

export type PromotionPatch = Partial<
    Pick<
        PromotionInsert,
        | "name"
        | "multiplier"
        | "recipients"
        | "merchantIds"
        | "startsAt"
        | "endsAt"
        | "budget"
    >
>;

export class PromotionRepository {
    // Read on every estimated-rewards call; the consume guard, not this cache, protects the budget.
    private readonly liveCache = new LRUCache<string, PromotionSelect[]>({
        max: 1,
        ttl: 30_000,
    });

    async findAll(): Promise<PromotionSelect[]> {
        return db
            .select()
            .from(promotionsTable)
            .orderBy(desc(promotionsTable.startsAt));
    }

    async findById(id: string): Promise<PromotionSelect | null> {
        const [row] = await db
            .select()
            .from(promotionsTable)
            .where(eq(promotionsTable.id, id))
            .limit(1);
        return row ?? null;
    }

    /** Enabled promotions that can still boost an interaction, cached 30 s. */
    async findLive(now = new Date()): Promise<PromotionSelect[]> {
        const cached = this.liveCache.get(LIVE_CACHE_KEY);
        if (cached) return cached;
        const rows = await db
            .select()
            .from(promotionsTable)
            .where(
                and(
                    isNull(promotionsTable.disabledAt),
                    gt(
                        promotionsTable.endsAt,
                        new Date(now.getTime() - LIVE_LOOKBACK_MS)
                    )
                )
            );
        this.liveCache.set(LIVE_CACHE_KEY, rows);
        return rows;
    }

    /** `null` when the code is taken. */
    async create(values: PromotionInsert): Promise<PromotionSelect | null> {
        const [row] = await db
            .insert(promotionsTable)
            .values(values)
            .onConflictDoNothing({ target: promotionsTable.code })
            .returning();
        this.invalidateCache();
        return row ?? null;
    }

    /** `null` when the promotion is gone or the new budget is below what it already spent. */
    async update(
        id: string,
        patch: PromotionPatch
    ): Promise<PromotionSelect | null> {
        const [row] = await db
            .update(promotionsTable)
            .set({ ...patch, updatedAt: new Date() })
            .where(
                and(
                    eq(promotionsTable.id, id),
                    patch.budget === undefined
                        ? undefined
                        : lte(promotionsTable.budgetUsed, patch.budget)
                )
            )
            .returning();
        this.invalidateCache();
        return row ?? null;
    }

    async setDisabled(
        id: string,
        disabled: boolean
    ): Promise<PromotionSelect | null> {
        const now = new Date();
        const [row] = await db
            .update(promotionsTable)
            .set({ disabledAt: disabled ? now : null, updatedAt: now })
            .where(eq(promotionsTable.id, id))
            .returning();
        this.invalidateCache();
        return row ?? null;
    }

    /** Reserves `amount` of the budget, all or nothing; run it in the tx inserting the boost. */
    async consume(
        id: string,
        amount: number,
        runner: PgRunner = db
    ): Promise<boolean> {
        const rows = await runner
            .update(promotionsTable)
            .set({
                budgetUsed: sql`${promotionsTable.budgetUsed} + ${amount}`,
            })
            .where(
                and(
                    eq(promotionsTable.id, id),
                    sql`${promotionsTable.budgetUsed} + ${amount} <= ${promotionsTable.budget}`
                )
            )
            .returning({ id: promotionsTable.id });
        return rows.length > 0;
    }

    /** Gives back the budget of boosts that will never pay (refund, expiry). */
    async restore(amountsById: Map<string, number>): Promise<void> {
        for (const [id, amount] of amountsById) {
            if (amount <= 0) continue;
            await db
                .update(promotionsTable)
                .set({
                    budgetUsed: sql`GREATEST(${promotionsTable.budgetUsed} - ${amount}, 0)`,
                })
                .where(eq(promotionsTable.id, id));
        }
        this.invalidateCache();
    }

    invalidateCache(): void {
        this.liveCache.clear();
    }
}
