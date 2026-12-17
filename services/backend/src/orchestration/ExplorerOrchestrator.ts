import { log } from "@backend-infrastructure";
import { HttpError } from "@backend-utils";
import {
    extractMinPurchaseAmount,
    pickFlatBasket,
    pickTierBasket,
} from "@frak-labs/core-sdk/rewards";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { LRUCache } from "lru-cache";
import type { Address } from "viem";
import { affiliateBrandTable } from "../domain/affiliate/db/schema";
import { isActiveCampaign } from "../domain/campaign/db/activeCampaign";
import { campaignRulesTable } from "../domain/campaign/db/schema";
import type {
    CampaignRuleDefinition,
    RewardDefinition,
} from "../domain/campaign/schemas";
import { subscriptionStepBy } from "../domain/campaign/schemas";
import { stepRanges } from "../domain/campaign/services/EstimatedRewardService";
import {
    merchantExplorerRankingTable,
    merchantsTable,
} from "../domain/merchant/db/schema";
import { listedOnExplorerSql } from "../domain/merchant/explorerListing";
import type {
    MerchantRepository,
    MerchantSelect,
} from "../domain/merchant/repositories/MerchantRepository";
import type { ExplorerConfig } from "../domain/merchant/schemas";
import type { MerchantResolveService } from "../domain/merchant/services/MerchantResolveService";
import {
    boostsRecipient,
    type PromotionSelect,
    toRewardPromotion,
} from "../domain/promotion";
import { interactionLogsTable } from "../domain/rewards/db/schema";
import { queryExplorerCardViews } from "../infrastructure/integrations/posthog/endpoints";
import { db } from "../infrastructure/persistence/postgres";
import type {
    PricingRepository,
    TokenPrice,
} from "../infrastructure/pricing/PricingRepository";
import type { PromotionOrchestrator } from "./promotion";
import type {
    ExplorerMerchantItem,
    ExplorerQueryResult,
} from "./schemas/explorerSchemas";

type MerchantReward = { boosted: number; regular: number };

type ExplorerQueryParams = {
    limit?: number;
    offset?: number;
};

// Popularity window: interactions in the trailing 30 days.
const POPULARITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

// Views refresh at most every 2 hours: the PostHog endpoint is materialized every 6.
const VIEWS_CACHE_TTL_MS = 2 * 60 * 60 * 1000;
// A failed run is retried sooner, serving the last good map meanwhile.
const VIEWS_FAILURE_CACHE_TTL_MS = 5 * 60 * 1000;
const VIEWS_CACHE_KEY = "all";

export class ExplorerOrchestrator {
    constructor(
        private readonly pricingRepository: PricingRepository,
        private readonly promotionOrchestrator: PromotionOrchestrator,
        private readonly merchants: MerchantRepository,
        private readonly merchantResolve: MerchantResolveService
    ) {}

    private readonly cache = new LRUCache<string, ExplorerQueryResult>({
        max: 128,
        ttl: 30_000,
    });

    // Total explorer-card views per merchant, keyed by a single global key
    // (one endpoint run covers every merchant). Kept separate from the
    // per-page query cache so the PostHog call runs at most 2-hourly.
    private readonly viewsCache = new LRUCache<string, Map<string, number>>({
        max: 1,
        ttl: VIEWS_CACHE_TTL_MS,
        fetchMethod: async (_key, stale, { options }) => {
            const views = await queryExplorerCardViews();
            if (views) return views;
            options.ttl = VIEWS_FAILURE_CACHE_TTL_MS;
            return stale ?? new Map<string, number>();
        },
    });

    async queryMerchants(
        params: ExplorerQueryParams
    ): Promise<ExplorerQueryResult> {
        const limit = params.limit ?? 20;
        const offset = params.offset ?? 0;
        const cacheKey = `${limit}:${offset}`;

        const cached = this.cache.get(cacheKey);
        if (cached) {
            return cached;
        }

        const result = await this.fetchMerchants(limit, offset);
        this.cache.set(cacheKey, result);
        return result;
    }

    invalidateCache(): void {
        this.cache.clear();
    }

    async updateExplorer(
        merchantId: string,
        patch: { config?: ExplorerConfig; enabled?: boolean }
    ): Promise<MerchantSelect | null> {
        const updated = await this.merchants.updateExplorer(merchantId, patch);
        this.invalidateCache();
        if (updated) this.merchantResolve.invalidateForMerchant(updated);
        return updated;
    }

    async setHidden(
        merchantId: string,
        hidden: boolean,
        actor: string
    ): Promise<void> {
        const updated = await this.merchants.setExplorerHidden(
            merchantId,
            hidden
        );
        if (!updated) {
            throw HttpError.notFound(
                "MERCHANT_NOT_FOUND",
                "No merchant has this id"
            );
        }
        this.invalidateCache();
        this.merchantResolve.invalidateForMerchant(updated);
        log.info(
            { merchantId, hidden, actor },
            "merchant explorer visibility changed by admin"
        );
    }

    private async fetchMerchants(
        limit: number,
        offset: number
    ): Promise<ExplorerQueryResult> {
        const now = new Date();
        // ISO string (not a raw Date): inside a raw `sql` template drizzle skips
        // the timestamp column encoder, so a Date object reaches the driver
        // unconverted and Postgres can't parse it. Matches how drizzle sends
        // timestamp comparisons elsewhere in this query.
        const popularitySince = new Date(
            now.getTime() - POPULARITY_WINDOW_MS
        ).toISOString();

        const rows = await db
            .select({
                id: merchantsTable.id,
                name: merchantsTable.name,
                domain: merchantsTable.domain,
                explorerConfig: merchantsTable.explorerConfig,
                defaultRewardToken: merchantsTable.defaultRewardToken,
                activeCampaignCount: count(campaignRulesTable.id).as(
                    "active_campaign_count"
                ),
                // Freshest active campaign, favouring publish time and falling
                // back to creation time for never-republished drafts.
                recentAt: sql<Date | null>`MAX(COALESCE(
                    ${campaignRulesTable.publishedAt},
                    ${campaignRulesTable.createdAt}
                ))`.as("recent_at"),
                // Soonest end date among active campaigns (MIN ignores the
                // NULL/no-end-date campaigns), null when none expire.
                expiringAt:
                    sql<Date | null>`MIN(${campaignRulesTable.expiresAt})`.as(
                        "expiring_at"
                    ),
                // Trailing-month interaction count. Correlated scalar subquery
                // (keyed on the grouped merchant id) so it never fans out the
                // campaign-count grouping.
                popularity: sql<number>`(
                    SELECT COUNT(*) FROM ${interactionLogsTable}
                    WHERE ${interactionLogsTable.merchantId} = ${merchantsTable.id}
                    AND ${interactionLogsTable.cancelledAt} IS NULL
                    AND ${interactionLogsTable.createdAt} >= ${popularitySince}
                )`
                    .mapWith(Number)
                    .as("popularity"),
                // Correlated EXISTS (not a join) so multiple affiliate brand
                // links per merchant never fan out the campaign-count grouping.
                integration: sql<"native" | "affiliate">`CASE WHEN EXISTS (
                    SELECT 1 FROM ${affiliateBrandTable}
                    WHERE ${affiliateBrandTable.merchantId} = ${merchantsTable.id}
                ) THEN 'affiliate' ELSE 'native' END`.as("integration"),
                totalResult: sql<number>`COUNT(*) OVER()`
                    .mapWith(Number)
                    .as("total_result"),
            })
            .from(merchantsTable)
            .innerJoin(
                campaignRulesTable,
                and(
                    eq(campaignRulesTable.merchantId, merchantsTable.id),
                    isActiveCampaign(now)
                )
            )
            .leftJoin(
                merchantExplorerRankingTable,
                eq(merchantExplorerRankingTable.merchantId, merchantsTable.id)
            )
            .where(listedOnExplorerSql())
            .groupBy(
                merchantsTable.id,
                merchantExplorerRankingTable.manualBoost
            )
            .orderBy(
                sql`COALESCE(${merchantExplorerRankingTable.manualBoost}, 0) DESC`,
                sql`COUNT(${campaignRulesTable.id}) DESC`
            )
            .limit(limit)
            .offset(offset);

        if (rows.length === 0) {
            return { totalResult: 0, merchants: [] };
        }

        const totalResult = rows[0]?.totalResult ?? 0;

        const promotionByMerchant =
            await this.promotionOrchestrator.forExplorerMerchants(
                rows.map((row) => row.id),
                now
            );
        const [rewardByMerchant, viewsByMerchant] = await Promise.all([
            this.computeMaxRewardByMerchant(
                rows.map((row) => ({
                    merchantId: row.id,
                    defaultRewardToken: row.defaultRewardToken,
                })),
                promotionByMerchant,
                now
            ),
            this.getViewsByMerchant(),
        ]);

        const merchants: ExplorerMerchantItem[] = rows.map((row) => ({
            id: row.id,
            name: row.name,
            domain: row.domain,
            explorerConfig: row.explorerConfig ?? null,
            activeCampaignCount: Number(row.activeCampaignCount),
            integration: row.integration,
            popularity: Number(row.popularity),
            views: viewsByMerchant.get(row.id) ?? 0,
            recent: row.recentAt ? new Date(row.recentAt).toISOString() : null,
            expiring: row.expiringAt
                ? new Date(row.expiringAt).toISOString()
                : null,
            reward: rewardByMerchant.get(row.id)?.boosted ?? null,
            ...explorerPromotion(
                promotionByMerchant.get(row.id),
                rewardByMerchant.get(row.id)
            ),
        }));

        return { totalResult, merchants };
    }

    /**
     * Total `explorer_card_viewed` impressions per merchant id, from the
     * `explorer_card_views` PostHog endpoint. A failed run serves the last
     * good map (else an empty one) for 5 minutes rather than breaking the explorer.
     */
    private async getViewsByMerchant(): Promise<Map<string, number>> {
        return (
            (await this.viewsCache.fetch(VIEWS_CACHE_KEY)) ??
            new Map<string, number>()
        );
    }

    /**
     * Highest euro-valued reward a user could earn per merchant, across its
     * active campaigns. Percentage rewards are valued against a reference
     * basket (shared with the wallet frontend); fixed/tiered token payouts are
     * converted via the token's live price (falling back to the merchant's
     * default reward token when a reward omits its own). Tokens without a price
     * simply contribute 0. Returns an empty map when nothing can be valued.
     */
    private async computeMaxRewardByMerchant(
        merchants: { merchantId: string; defaultRewardToken: Address }[],
        promotionByMerchant: Map<string, PromotionSelect>,
        now: Date
    ): Promise<Map<string, MerchantReward>> {
        const merchantIds = merchants.map((m) => m.merchantId);
        const defaultTokenByMerchant = new Map(
            merchants.map((m) => [m.merchantId, m.defaultRewardToken])
        );

        const campaigns = await db
            .select({
                merchantId: campaignRulesTable.merchantId,
                rule: campaignRulesTable.rule,
            })
            .from(campaignRulesTable)
            .where(
                and(
                    inArray(campaignRulesTable.merchantId, merchantIds),
                    isActiveCampaign(now)
                )
            );

        const priceByToken = await this.fetchRewardPrices(
            campaigns,
            defaultTokenByMerchant
        );

        const rewardByMerchant = new Map<string, MerchantReward>();
        for (const campaign of campaigns) {
            const fallback = defaultTokenByMerchant.get(campaign.merchantId);
            const minPurchase = extractMinPurchaseAmount(
                campaign.rule.conditions
            );
            const promotion = promotionByMerchant.get(campaign.merchantId);
            // A plan step is held when created, so a promotion never boosts it.
            const campaignValue = (boost: boolean) =>
                campaign.rule.subscription
                    ? planEurValue(
                          campaign.rule,
                          fallback,
                          priceByToken,
                          minPurchase
                      )
                    : maxRewardEurValue(
                          campaign.rule.rewards,
                          fallback,
                          priceByToken,
                          minPurchase,
                          boost ? promotion : undefined
                      );
            const current = rewardByMerchant.get(campaign.merchantId);
            const boosted = Math.max(
                current?.boosted ?? 0,
                campaignValue(true)
            );
            if (boosted > 0) {
                rewardByMerchant.set(campaign.merchantId, {
                    boosted,
                    regular: Math.max(
                        current?.regular ?? 0,
                        campaignValue(false)
                    ),
                });
            }
        }

        return rewardByMerchant;
    }

    /**
     * Fetch the live price of every token referenced by the given campaigns
     * (reward-level override, else the owning merchant's default), once each.
     */
    private async fetchRewardPrices(
        campaigns: {
            merchantId: string;
            rule: { rewards: RewardDefinition[] };
        }[],
        defaultTokenByMerchant: Map<string, Address>
    ): Promise<Map<Address, TokenPrice>> {
        const tokens = new Set<Address>();
        for (const campaign of campaigns) {
            const fallback = defaultTokenByMerchant.get(campaign.merchantId);
            for (const reward of campaign.rule.rewards) {
                const token = rewardToken(reward, fallback);
                if (token) tokens.add(token);
            }
        }

        const priceByToken = new Map<Address, TokenPrice>();
        await Promise.all(
            [...tokens].map(async (token) => {
                const price = await this.pricingRepository.getTokenPrice({
                    token,
                });
                if (price) priceByToken.set(token, price);
            })
        );
        return priceByToken;
    }
}

function rewardToken(
    reward: RewardDefinition,
    fallback: Address | undefined
): Address | undefined {
    return (reward.token as Address | undefined) ?? fallback;
}

export function explorerPromotion(
    promotion: PromotionSelect | undefined,
    reward: MerchantReward | undefined
): Pick<ExplorerMerchantItem, "promotion"> {
    if (!(promotion && reward && reward.boosted > reward.regular)) return {};
    return {
        promotion: {
            ...toRewardPromotion(promotion),
            regularReward: reward.regular,
        },
    };
}

// Highest euro value among a campaign's reward definitions, boosted by `promotion` when given.
export function maxRewardEurValue(
    rewards: RewardDefinition[],
    fallbackToken: Address | undefined,
    priceByToken: Map<Address, TokenPrice>,
    minPurchase: number | undefined,
    promotion?: PromotionSelect
): number {
    let max = 0;
    for (const reward of rewards) {
        const token = rewardToken(reward, fallbackToken);
        const price = token ? priceByToken.get(token) : undefined;
        const multiplier =
            promotion && boostsRecipient(promotion, reward.recipient)
                ? promotion.multiplier
                : 1;
        const value =
            rewardDefinitionEurValue(reward, price, minPurchase) * multiplier;
        if (value > max) max = value;
    }
    return max;
}

/**
 * Euro value of a whole subscription plan for its best-paid side: every step
 * of every range, a percentage of an `amount` plan's later steps valued on
 * its step amount (reward-token units, so priced like a cap) like the estimate does.
 */
export function planEurValue(
    rule: CampaignRuleDefinition,
    fallbackToken: Address | undefined,
    priceByToken: Map<Address, TokenPrice>,
    minPurchase: number | undefined
): number {
    const stepAmount =
        subscriptionStepBy(rule) === "amount"
            ? rule.subscription?.stepAmount
            : undefined;
    const totals = new Map<string, number>();
    for (const { from, to } of stepRanges(rule.rewards)) {
        for (const reward of rule.rewards) {
            const { cycles } = reward;
            if (!cycles || cycles.from > from || from > cycles.to) continue;
            const token = rewardToken(reward, fallbackToken);
            const price = token ? priceByToken.get(token) : undefined;
            const perStep = planStepEurValue(
                reward,
                price,
                from > 1 ? stepAmount : undefined,
                minPurchase
            );
            totals.set(
                reward.recipient,
                (totals.get(reward.recipient) ?? 0) + perStep * (to - from + 1)
            );
        }
    }
    return Math.max(0, ...totals.values());
}

/** A later step of an `amount` plan is valued on the step amount, in reward-token units. */
function planStepEurValue(
    reward: RewardDefinition,
    price: TokenPrice | undefined,
    laterStepAmount: number | undefined,
    minPurchase: number | undefined
): number {
    if (laterStepAmount !== undefined && reward.amountType === "percentage") {
        return percentageRewardEurValue(
            reward,
            price,
            undefined,
            price ? laterStepAmount * price.eur : 0
        );
    }
    return rewardDefinitionEurValue(reward, price, minPurchase);
}

/**
 * Euro value of a single reward definition. Percentage payouts are valued
 * against a reference basket (`pickFlatBasket`/`pickTierBasket`, shared with
 * the wallet frontend so both surfaces advertise the same figure); token
 * amounts are priced through `price` (0 when no price is available, matching
 * the estimated-reward behaviour).
 */
function rewardDefinitionEurValue(
    reward: RewardDefinition,
    price: TokenPrice | undefined,
    minPurchase: number | undefined
): number {
    switch (reward.amountType) {
        case "fixed":
            return price ? reward.amount * price.eur : 0;
        case "percentage":
            return percentageRewardEurValue(reward, price, minPurchase);
        case "tiered":
            return tieredRewardEurValue(reward, price);
    }
}

function percentageRewardEurValue(
    reward: Extract<RewardDefinition, { amountType: "percentage" }>,
    price: TokenPrice | undefined,
    minPurchase: number | undefined,
    basket = pickFlatBasket(minPurchase)
): number {
    let value = (reward.percent / 100) * basket;
    // minAmount/maxAmount are token caps — valued only when a price is known.
    // Compare against `undefined` (not falsy) so a legitimate `0` cap applies.
    if (price && reward.minAmount !== undefined) {
        value = Math.max(value, reward.minAmount * price.eur);
    }
    if (price && reward.maxAmount !== undefined) {
        value = Math.min(value, reward.maxAmount * price.eur);
    }
    return value;
}

function tieredRewardEurValue(
    reward: Extract<RewardDefinition, { amountType: "tiered" }>,
    price: TokenPrice | undefined
): number {
    let max = 0;
    for (const tier of reward.tiers) {
        // Percentage tiers apply to a basket picked within the tier's [min, max]
        // range (shared with the frontend); flat tiers are priced token amounts.
        const value =
            "percent" in tier
                ? (tier.percent / 100) *
                  pickTierBasket(tier.minValue, tier.maxValue)
                : price
                  ? tier.amount * price.eur
                  : 0;
        if (value > max) max = value;
    }
    return max;
}
