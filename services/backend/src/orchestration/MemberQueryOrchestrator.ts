import {
    and,
    count,
    countDistinct,
    eq,
    gte,
    inArray,
    isNull,
    lte,
    min,
    type SQL,
    sql,
} from "drizzle-orm";
import type { Static } from "elysia";
import { type Address, getAddress } from "viem";
import { identityNodesTable } from "../domain/identity/db/schema";
import { merchantsTable } from "../domain/merchant/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
    unearnedPlanStep,
} from "../domain/rewards/db/schema";
import { db } from "../infrastructure/persistence/postgres";
import type { PricingRepository } from "../infrastructure/pricing/PricingRepository";
import { buildRewardsExpression, getTokenPrices } from "./campaigns/rewards";
import type {
    MemberFilterSchema,
    MemberItemSchema,
    MemberQueryResultSchema,
    MemberSortSchema,
} from "./schemas/memberSchemas";

export type MemberQueryFilter = Static<typeof MemberFilterSchema>;
export type MemberQuerySort = Static<typeof MemberSortSchema>;
export type MemberItem = Static<typeof MemberItemSchema>;
export type MemberQueryResult = Static<typeof MemberQueryResultSchema>;

export type MemberQueryParams = {
    limit?: number;
    offset?: number;
    sort?: MemberQuerySort;
    filter?: MemberQueryFilter;
    /**
     * Caller's preferred display currency (lowercase SDK `Currency`).
     * Drives the token→fiat conversion of `totalRewardsFiat`. Normalised
     * via `toFiatCurrency` (defaults EUR).
     */
    currency?: string;
};

/**
 * One row per identity group with its interaction totals. Rewards are
 * aggregated apart from it ({@link rewardStats}): joining both tables on the
 * group multiplies each side by the rows of the other.
 */
function interactionStats(merchantIds: string[]) {
    return db
        .select({
            groupId: interactionLogsTable.identityGroupId,
            totalInteractions: count().as("total_interactions"),
            firstInteraction: min(interactionLogsTable.createdAt).as(
                "first_interaction"
            ),
            merchantIdsAgg: sql<
                string[]
            >`ARRAY_AGG(DISTINCT ${interactionLogsTable.merchantId})`.as(
                "merchant_ids"
            ),
        })
        .from(interactionLogsTable)
        .where(inArray(interactionLogsTable.merchantId, merchantIds))
        .groupBy(interactionLogsTable.identityGroupId)
        .as("interaction_stats");
}

type InteractionStats = ReturnType<typeof interactionStats>;

/** Earned rewards per identity group: cancelled rows and reserved plan steps are no reward yet. */
function rewardStats(merchantIds: string[], fiatRewardsExpr: SQL) {
    return db
        .select({
            groupId: assetLogsTable.identityGroupId,
            totalRewardsFiat:
                sql<string>`COALESCE(SUM(${fiatRewardsExpr}), 0)`.as(
                    "total_rewards_fiat"
                ),
        })
        .from(assetLogsTable)
        .where(
            and(
                inArray(assetLogsTable.merchantId, merchantIds),
                isNull(assetLogsTable.cancelledAt),
                sql`NOT ${unearnedPlanStep}`
            )
        )
        .groupBy(assetLogsTable.identityGroupId)
        .as("reward_stats");
}

type RewardStats = ReturnType<typeof rewardStats>;

export class MemberQueryOrchestrator {
    constructor(private readonly pricingRepository: PricingRepository) {}

    private scopeMerchantIds(
        accessible: string[],
        filter?: string[]
    ): string[] {
        if (!filter || filter.length === 0) return accessible;
        const accessibleSet = new Set(accessible);
        return filter.filter((id) => accessibleSet.has(id));
    }

    private audienceWhereCondition(): SQL | undefined {
        return and(
            eq(identityNodesTable.identityType, "wallet"),
            isNull(identityNodesTable.merchantId),
            isNull(identityNodesTable.unlinkedAt)
        );
    }

    async queryMembers(
        accessibleMerchantIds: string[],
        params: MemberQueryParams
    ): Promise<MemberQueryResult> {
        if (accessibleMerchantIds.length === 0) {
            return { totalResult: 0, members: [] };
        }

        const merchantIds = this.scopeMerchantIds(
            accessibleMerchantIds,
            params.filter?.merchantIds
        );
        if (merchantIds.length === 0) {
            return { totalResult: 0, members: [] };
        }

        const tokenPrices = await getTokenPrices(
            this.pricingRepository,
            inArray(assetLogsTable.merchantId, merchantIds),
            params.currency
        );
        const fiatRewardsExpr = buildRewardsExpression(tokenPrices);

        const interactions = interactionStats(merchantIds);
        const rewards = rewardStats(merchantIds, fiatRewardsExpr);
        const filterConditions = this.buildFilterConditions(
            params.filter,
            interactions
        );
        const sortExpr = this.buildSortExpression(
            params.sort,
            interactions,
            rewards
        );

        const limit = params.limit ?? 20;
        const offset = params.offset ?? 0;

        const [countResult] = await db
            .select({ total: countDistinct(identityNodesTable.groupId) })
            .from(identityNodesTable)
            .innerJoin(
                interactions,
                eq(interactions.groupId, identityNodesTable.groupId)
            )
            .where(and(this.audienceWhereCondition(), filterConditions));
        const totalResult = countResult?.total ?? 0;

        if (totalResult === 0) {
            return { totalResult: 0, members: [] };
        }

        const rows = await db
            .select({
                walletAddress:
                    sql<Address>`${identityNodesTable.identityValue}`.as(
                        "wallet_address"
                    ),
                groupId: identityNodesTable.groupId,
                totalInteractions: interactions.totalInteractions,
                totalRewardsFiat:
                    sql<number>`ROUND(COALESCE(${rewards.totalRewardsFiat}, 0)::NUMERIC, 2)`.as(
                        "total_rewards_fiat"
                    ),
                firstInteraction: interactions.firstInteraction,
                merchantIdsAgg: interactions.merchantIdsAgg,
            })
            .from(identityNodesTable)
            .innerJoin(
                interactions,
                eq(interactions.groupId, identityNodesTable.groupId)
            )
            .leftJoin(rewards, eq(rewards.groupId, identityNodesTable.groupId))
            .where(and(this.audienceWhereCondition(), filterConditions))
            .orderBy(sortExpr)
            .limit(limit)
            .offset(offset);

        const allMerchantIds = new Set<string>();
        for (const row of rows) {
            if (row.merchantIdsAgg) {
                for (const id of row.merchantIdsAgg) {
                    if (id) allMerchantIds.add(id);
                }
            }
        }

        const merchantNameMap = await this.getMerchantNameMap([
            ...allMerchantIds,
        ]);

        const members: MemberItem[] = rows.map((row) => {
            const mIds = (row.merchantIdsAgg ?? []).filter(Boolean);
            return {
                user: getAddress(row.walletAddress),
                totalInteractions: Number(row.totalInteractions),
                totalRewardsFiat: Number(row.totalRewardsFiat),
                firstInteractionTimestamp: row.firstInteraction
                    ? row.firstInteraction.toISOString()
                    : "",
                merchantIds: mIds,
                merchantNames: mIds.map(
                    (id) => merchantNameMap.get(id) ?? "Unknown"
                ),
            };
        });

        return { totalResult, members };
    }

    async countMembers(
        accessibleMerchantIds: string[],
        filter?: MemberQueryFilter
    ): Promise<number> {
        if (accessibleMerchantIds.length === 0) return 0;

        const merchantIds = this.scopeMerchantIds(
            accessibleMerchantIds,
            filter?.merchantIds
        );
        if (merchantIds.length === 0) return 0;

        const interactions = interactionStats(merchantIds);
        const [result] = await db
            .select({ total: countDistinct(identityNodesTable.groupId) })
            .from(identityNodesTable)
            .innerJoin(
                interactions,
                eq(interactions.groupId, identityNodesTable.groupId)
            )
            .where(
                and(
                    this.audienceWhereCondition(),
                    this.buildFilterConditions(filter, interactions)
                )
            );

        return result?.total ?? 0;
    }

    // No asset_logs join / pricing here (unlike queryMembers): the supported
    // filters never touch rewards, so the audience needs only the
    // identity_nodes x interaction_logs aggregate.
    async resolveWallets(
        accessibleMerchantIds: string[],
        filter?: MemberQueryFilter
    ): Promise<Address[]> {
        if (accessibleMerchantIds.length === 0) return [];

        const merchantIds = this.scopeMerchantIds(
            accessibleMerchantIds,
            filter?.merchantIds
        );
        if (merchantIds.length === 0) return [];

        const interactions = interactionStats(merchantIds);
        const rows = await db
            .selectDistinct({
                wallet: sql<Address>`${identityNodesTable.identityValue}`.as(
                    "wallet_address"
                ),
            })
            .from(identityNodesTable)
            .innerJoin(
                interactions,
                eq(interactions.groupId, identityNodesTable.groupId)
            )
            .where(
                and(
                    this.audienceWhereCondition(),
                    this.buildFilterConditions(filter, interactions)
                )
            );

        return rows.map((row) => getAddress(row.wallet));
    }

    private buildFilterConditions(
        filter: MemberQueryFilter | undefined,
        interactions: InteractionStats
    ): SQL | undefined {
        const conditions: SQL[] = [];

        if (filter?.interactions?.min !== undefined) {
            conditions.push(
                gte(interactions.totalInteractions, filter.interactions.min)
            );
        }
        if (filter?.interactions?.max !== undefined) {
            conditions.push(
                lte(interactions.totalInteractions, filter.interactions.max)
            );
        }

        if (filter?.firstInteractionTimestamp?.min !== undefined) {
            const minDate = new Date(
                filter.firstInteractionTimestamp.min * 1000
            );
            conditions.push(gte(interactions.firstInteraction, minDate));
        }
        if (filter?.firstInteractionTimestamp?.max !== undefined) {
            const maxDate = new Date(
                filter.firstInteractionTimestamp.max * 1000
            );
            conditions.push(lte(interactions.firstInteraction, maxDate));
        }

        if (conditions.length === 0) return undefined;
        return and(...conditions);
    }

    private buildSortExpression(
        sort: MemberQuerySort | undefined,
        interactions: InteractionStats,
        rewards: RewardStats
    ): SQL {
        const direction = sort?.order === "asc" ? sql`ASC` : sql`DESC`;

        switch (sort?.by) {
            case "totalInteractions":
                return sql`${interactions.totalInteractions} ${direction}`;
            case "totalRewardsFiat":
                return sql`COALESCE(${rewards.totalRewardsFiat}, 0) ${direction}`;
            default:
                return sql`${interactions.firstInteraction} ${direction}`;
        }
    }

    private async getMerchantNameMap(
        merchantIds: string[]
    ): Promise<Map<string, string>> {
        if (merchantIds.length === 0) return new Map();

        const merchants = await db
            .select({ id: merchantsTable.id, name: merchantsTable.name })
            .from(merchantsTable)
            .where(inArray(merchantsTable.id, merchantIds));

        return new Map(merchants.map((m) => [m.id, m.name]));
    }
}
