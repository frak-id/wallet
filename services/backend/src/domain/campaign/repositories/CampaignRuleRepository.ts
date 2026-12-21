import { and, desc, eq, inArray } from "drizzle-orm";
import { LRUCache } from "lru-cache";
import { db, type PgTx } from "../../../infrastructure/persistence/postgres";
import { isActiveCampaign } from "../db/activeCampaign";
import {
    type CampaignRuleInsert,
    type CampaignRuleSelect,
    campaignRulesTable,
} from "../db/schema";
import type {
    BudgetConfig,
    BudgetUsed,
    CampaignStatus,
    CampaignTrigger,
} from "../schemas";
import type { BudgetConsumptionResult } from "../types";

function computeNextResetAt(durationInSeconds: number): string {
    const now = Date.now();
    const nextReset = now + durationInSeconds * 1000;
    return new Date(nextReset).toISOString();
}

function processBudgetUsed(
    config: BudgetConfig,
    used: BudgetUsed,
    amount: number
): {
    canConsume: boolean;
    exceededLabel?: string;
    updatedUsed: BudgetUsed;
    remaining: Record<string, number>;
} {
    const now = new Date().toISOString();
    const updatedUsed: BudgetUsed = { ...used };
    const remaining: Record<string, number> = {};

    for (const budget of config) {
        const current = updatedUsed[budget.label] ?? { used: 0 };

        if (
            budget.durationInSeconds !== null &&
            current.resetAt &&
            current.resetAt < now
        ) {
            current.used = 0;
            current.resetAt = computeNextResetAt(budget.durationInSeconds);
        }

        if (budget.durationInSeconds !== null && !current.resetAt) {
            current.resetAt = computeNextResetAt(budget.durationInSeconds);
        }

        const newUsed = current.used + amount;
        if (newUsed > budget.amount) {
            return {
                canConsume: false,
                exceededLabel: budget.label,
                updatedUsed,
                remaining,
            };
        }

        updatedUsed[budget.label] = {
            ...current,
            used: newUsed,
        };
        remaining[budget.label] = budget.amount - newUsed;
    }

    return { canConsume: true, updatedUsed, remaining };
}

/** Room for one more payout of the fixed rewards. Unlocked read: a race can still lose. */
export function hasRemainingBudget(
    campaign: Pick<CampaignRuleSelect, "rule" | "budgetConfig" | "budgetUsed">
): boolean {
    if (!campaign.budgetConfig?.length) return true;
    const payout = campaign.rule.rewards.reduce(
        (sum, reward) =>
            reward.amountType === "fixed" ? sum + reward.amount : sum,
        0
    );
    return processBudgetUsed(
        campaign.budgetConfig,
        campaign.budgetUsed ?? {},
        payout
    ).canConsume;
}

/** Budget to hand back. Without `reservedAt`, it was reserved in the window that is running. */
export type BudgetRelease = { amount: number; reservedAt?: Date };

/**
 * Reverse prior budget consumptions. A windowed budget only takes back what
 * its running window reserved: an amount from an earlier window was never
 * counted in this one, and subtracting it would let the cap be exceeded.
 */
export function processBudgetRestore(
    config: BudgetConfig,
    used: BudgetUsed,
    releases: BudgetRelease[]
): BudgetUsed {
    const now = new Date().toISOString();
    const updatedUsed: BudgetUsed = { ...used };

    for (const budget of config) {
        const current = updatedUsed[budget.label];
        if (!current) continue;

        const windowMs =
            budget.durationInSeconds !== null && current.resetAt
                ? budget.durationInSeconds * 1000
                : null;
        if (windowMs !== null && current.resetAt && current.resetAt < now) {
            updatedUsed[budget.label] = {
                used: 0,
                resetAt: computeNextResetAt(windowMs / 1000),
            };
            continue;
        }

        const windowStart =
            windowMs !== null && current.resetAt
                ? Date.parse(current.resetAt) - windowMs
                : null;
        const amount = releases.reduce(
            (sum, release) =>
                windowStart !== null &&
                release.reservedAt &&
                release.reservedAt.getTime() < windowStart
                    ? sum
                    : sum + release.amount,
            0
        );
        updatedUsed[budget.label] = {
            ...current,
            used: Math.max(0, current.used - amount),
        };
    }

    return updatedUsed;
}

// Caps concurrent budget-restore transactions so `restoreBudgetsBatch`
// (unbounded campaigns from the expiry cron) can't exhaust the connection pool.
const RESTORE_BUDGET_CONCURRENCY = 5;

export class CampaignRuleRepository {
    private readonly activeRulesCache = new LRUCache<
        string,
        CampaignRuleSelect[]
    >({
        max: 256,
        // invalidateMerchantCache only evicts the local instance, so a pause or
        // archive on another replica stays unseen for up to one TTL — i.e. the
        // campaign keeps paying. 30s caps that cross-replica staleness window
        // until a shared invalidation bus replaces this stopgap.
        ttl: 30 * 1000,
    });

    async findById(id: string): Promise<CampaignRuleSelect | null> {
        const [result] = await db
            .select()
            .from(campaignRulesTable)
            .where(eq(campaignRulesTable.id, id))
            .limit(1);
        return result ?? null;
    }

    async findByIds(ids: string[]): Promise<CampaignRuleSelect[]> {
        if (ids.length === 0) return [];
        return db
            .select()
            .from(campaignRulesTable)
            .where(inArray(campaignRulesTable.id, ids));
    }

    async findActiveByMerchant(
        merchantId: string,
        trigger?: CampaignTrigger
    ): Promise<CampaignRuleSelect[]> {
        const cacheKey = trigger ? `${merchantId}:${trigger}` : merchantId;
        const cached = this.activeRulesCache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const now = new Date();

        const results = await db
            .select()
            .from(campaignRulesTable)
            .where(
                and(
                    eq(campaignRulesTable.merchantId, merchantId),
                    isActiveCampaign(now)
                )
            )
            .orderBy(desc(campaignRulesTable.priority));

        if (trigger) {
            const filtered = results.filter((r) => r.rule.trigger === trigger);
            this.activeRulesCache.set(cacheKey, filtered);
            return filtered;
        }

        this.activeRulesCache.set(cacheKey, results);
        return results;
    }

    async findMerchantIdsWithActiveCampaign(now: Date): Promise<Set<string>> {
        const rows = await db
            .selectDistinct({ merchantId: campaignRulesTable.merchantId })
            .from(campaignRulesTable)
            .where(isActiveCampaign(now));
        return new Set(rows.map((row) => row.merchantId));
    }

    invalidateMerchantCache(merchantId: string): void {
        for (const key of this.activeRulesCache.keys()) {
            if (key === merchantId || key.startsWith(`${merchantId}:`)) {
                this.activeRulesCache.delete(key);
            }
        }
    }

    async findByMerchantAndStatus(
        merchantId: string,
        statuses: CampaignStatus[]
    ): Promise<CampaignRuleSelect[]> {
        return db
            .select()
            .from(campaignRulesTable)
            .where(
                and(
                    eq(campaignRulesTable.merchantId, merchantId),
                    inArray(campaignRulesTable.status, statuses)
                )
            )
            .orderBy(desc(campaignRulesTable.priority));
    }

    async create(rule: CampaignRuleInsert): Promise<CampaignRuleSelect> {
        const [result] = await db
            .insert(campaignRulesTable)
            .values(rule)
            .returning();
        if (!result) {
            throw new Error("Failed to create campaign rule");
        }
        this.invalidateMerchantCache(rule.merchantId);
        return result;
    }

    // `fromStatuses` re-checks the status atomically (TOCTOU guard, see
    // `updateStatus` below); 0 rows means it changed concurrently.
    async update(
        id: string,
        updates: Partial<
            Pick<
                CampaignRuleInsert,
                "name" | "priority" | "rule" | "budgetConfig" | "expiresAt"
            >
        >,
        fromStatuses?: CampaignStatus[]
    ): Promise<CampaignRuleSelect | null> {
        const [result] = await db
            .update(campaignRulesTable)
            .set({ ...updates, updatedAt: new Date() })
            .where(
                fromStatuses
                    ? and(
                          eq(campaignRulesTable.id, id),
                          inArray(campaignRulesTable.status, fromStatuses)
                      )
                    : eq(campaignRulesTable.id, id)
            )
            .returning();
        if (result) {
            this.invalidateMerchantCache(result.merchantId);
        }
        return result ?? null;
    }

    // `status = ANY(fromStatuses)` guards against a concurrent transition
    // (TOCTOU race); 0 rows affected is treated as a conflict by callers.
    async updateStatus(
        id: string,
        fromStatuses: CampaignStatus[],
        status: CampaignStatus,
        extras?: { publishedAt?: Date; deactivatedAt?: Date | null }
    ): Promise<CampaignRuleSelect | null> {
        const [result] = await db
            .update(campaignRulesTable)
            .set({
                status,
                updatedAt: new Date(),
                ...extras,
            })
            .where(
                and(
                    eq(campaignRulesTable.id, id),
                    inArray(campaignRulesTable.status, fromStatuses)
                )
            )
            .returning();
        if (result) {
            this.invalidateMerchantCache(result.merchantId);
        }
        return result ?? null;
    }

    async publish(id: string): Promise<CampaignRuleSelect | null> {
        return this.updateStatus(id, ["draft"], "active", {
            publishedAt: new Date(),
        });
    }

    async pause(id: string): Promise<CampaignRuleSelect | null> {
        return this.updateStatus(id, ["active"], "paused", {
            deactivatedAt: new Date(),
        });
    }

    async resume(id: string): Promise<CampaignRuleSelect | null> {
        return this.updateStatus(id, ["paused"], "active", {
            deactivatedAt: null,
        });
    }

    async archive(id: string): Promise<CampaignRuleSelect | null> {
        return this.updateStatus(
            id,
            ["draft", "active", "paused"],
            "archived",
            {
                deactivatedAt: new Date(),
            }
        );
    }

    // Same TOCTOU guard: status is re-checked atomically in the DELETE so a
    // concurrent publish can't lose a just-live campaign's config.
    async delete(id: string): Promise<boolean> {
        const result = await db
            .delete(campaignRulesTable)
            .where(
                and(
                    eq(campaignRulesTable.id, id),
                    eq(campaignRulesTable.status, "draft")
                )
            )
            .returning({
                id: campaignRulesTable.id,
                merchantId: campaignRulesTable.merchantId,
            });
        if (result[0]) {
            this.invalidateMerchantCache(result[0].merchantId);
        }
        return result.length > 0;
    }

    /** With `tx`, the consumption joins the caller's transaction and is undone if it rolls back. */
    async consumeBudget(
        campaignRuleId: string,
        amount: number,
        tx?: PgTx
    ): Promise<BudgetConsumptionResult> {
        if (tx) return this.consumeBudgetIn(tx, campaignRuleId, amount);
        return db.transaction((inner) =>
            this.consumeBudgetIn(inner, campaignRuleId, amount)
        );
    }

    async restoreBudget(
        campaignRuleId: string,
        releases: BudgetRelease[],
        tx?: PgTx
    ): Promise<void> {
        if (tx) return this.restoreBudgetIn(tx, campaignRuleId, releases);
        await db.transaction((inner) =>
            this.restoreBudgetIn(inner, campaignRuleId, releases)
        );
    }

    private async consumeBudgetIn(
        tx: PgTx,
        campaignRuleId: string,
        amount: number
    ): Promise<BudgetConsumptionResult> {
        const [campaign] = await tx
            .select({
                budgetConfig: campaignRulesTable.budgetConfig,
                budgetUsed: campaignRulesTable.budgetUsed,
            })
            .from(campaignRulesTable)
            .where(eq(campaignRulesTable.id, campaignRuleId))
            .limit(1)
            .for("update");

        if (!campaign) {
            return {
                success: false,
                reason: "campaign_not_found" as const,
            };
        }

        if (!campaign.budgetConfig || campaign.budgetConfig.length === 0) {
            return { success: true, remaining: {} };
        }

        const currentUsed = campaign.budgetUsed ?? {};
        const result = processBudgetUsed(
            campaign.budgetConfig,
            currentUsed,
            amount
        );

        if (!result.canConsume) {
            return {
                success: false,
                reason: "budget_exceeded" as const,
                exceededBudget: result.exceededLabel,
            };
        }

        await tx
            .update(campaignRulesTable)
            .set({
                budgetUsed: result.updatedUsed,
                updatedAt: new Date(),
            })
            .where(eq(campaignRulesTable.id, campaignRuleId));

        return { success: true, remaining: result.remaining };
    }

    private async restoreBudgetIn(
        tx: PgTx,
        campaignRuleId: string,
        releases: BudgetRelease[]
    ): Promise<void> {
        const [campaign] = await tx
            .select({
                budgetConfig: campaignRulesTable.budgetConfig,
                budgetUsed: campaignRulesTable.budgetUsed,
            })
            .from(campaignRulesTable)
            .where(eq(campaignRulesTable.id, campaignRuleId))
            .limit(1)
            .for("update");

        if (!campaign?.budgetConfig || campaign.budgetConfig.length === 0) {
            return;
        }

        const updatedUsed = processBudgetRestore(
            campaign.budgetConfig,
            campaign.budgetUsed ?? {},
            releases
        );

        await tx
            .update(campaignRulesTable)
            .set({
                budgetUsed: updatedUsed,
                updatedAt: new Date(),
            })
            .where(eq(campaignRulesTable.id, campaignRuleId));
    }

    /**
     * Restore campaign budget for a batch of terminated rewards, one restore
     * call per campaign; a reward without a campaign is ignored.
     * @returns The amount handed back per campaign, for logging.
     */
    async restoreBudgetsBatch(
        rewards: {
            campaignRuleId: string | null;
            amount: string;
            createdAt: Date;
        }[]
    ): Promise<Record<string, number>> {
        const releasesByCampaign = new Map<string, BudgetRelease[]>();
        for (const reward of rewards) {
            if (!reward.campaignRuleId) continue;
            const releases =
                releasesByCampaign.get(reward.campaignRuleId) ?? [];
            releases.push({
                amount: Number.parseFloat(reward.amount),
                reservedAt: reward.createdAt,
            });
            releasesByCampaign.set(reward.campaignRuleId, releases);
        }

        // Chunked to bound fan-out: an unbounded `Promise.all` here could
        // open one connection per campaign and exhaust the shared pool.
        const restored: Record<string, number> = {};
        const entries = [...releasesByCampaign];
        for (let i = 0; i < entries.length; i += RESTORE_BUDGET_CONCURRENCY) {
            const chunk = entries.slice(i, i + RESTORE_BUDGET_CONCURRENCY);
            await Promise.all(
                chunk.map(async ([campaignRuleId, releases]) => {
                    await this.restoreBudget(campaignRuleId, releases);
                    restored[campaignRuleId] = releases.reduce(
                        (sum, release) => sum + release.amount,
                        0
                    );
                })
            );
        }
        return restored;
    }

    async findByMerchant(merchantId: string): Promise<CampaignRuleSelect[]> {
        return db
            .select()
            .from(campaignRulesTable)
            .where(eq(campaignRulesTable.merchantId, merchantId))
            .orderBy(desc(campaignRulesTable.priority));
    }
}
