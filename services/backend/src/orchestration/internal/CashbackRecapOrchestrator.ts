import {
    countDistinct,
    desc,
    eq,
    inArray,
    isNull,
    max,
    ne,
    type SQL,
    sql,
} from "drizzle-orm";
import { merchantsTable } from "../../domain/merchant/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import {
    interactionTypes,
    LIVE_ASSET_STATUSES,
} from "../../domain/rewards/schemas";
import { db } from "../../infrastructure/persistence/postgres";
import type { PricingRepository } from "../../infrastructure/pricing/PricingRepository";
import { buildRewardsExpression, getTokenPrices } from "../campaigns/rewards";
import type { CashbackBrand } from "../schemas/internalSchemas";

/** Brand rewards a buyer received for a purchase (welcome bonus or referee share), promotion boosts aside. */
function purchaseCashback(): SQL {
    const purchases = db
        .select({ id: interactionLogsTable.id })
        .from(interactionLogsTable)
        .where(eq(interactionLogsTable.type, interactionTypes.purchase));
    return sql.join(
        [
            inArray(assetLogsTable.recipientType, ["referee", "welcome_bonus"]),
            inArray(assetLogsTable.status, [...LIVE_ASSET_STATUSES]),
            inArray(assetLogsTable.interactionLogId, purchases),
            isNull(assetLogsTable.promotionId),
        ],
        sql` AND `
    );
}

/** Cashback paid to buyers per brand, priced in EUR, largest first. */
export class CashbackRecapOrchestrator {
    constructor(private readonly pricingRepository: PricingRepository) {}

    async recap(): Promise<CashbackBrand[]> {
        const scope = purchaseCashback();
        const eur = buildRewardsExpression(
            await getTokenPrices(this.pricingRepository, scope, "eur")
        );
        const { recipientType, status } = assetLogsTable;
        const countWhere = (filter: SQL) =>
            sql<number>`COUNT(*) FILTER (WHERE ${filter})`.mapWith(Number);
        const eurWhere = (filter: SQL) =>
            sql<number>`COALESCE(ROUND(SUM(${eur}) FILTER (WHERE ${filter}), 2), 0)`.mapWith(
                Number
            );
        const isWelcomeBonus = eq(recipientType, "welcome_bonus");
        const isReferee = eq(recipientType, "referee");

        return db
            .select({
                merchantId: assetLogsTable.merchantId,
                name: merchantsTable.name,
                domain: merchantsTable.domain,
                users: countDistinct(assetLogsTable.identityGroupId),
                welcomeBonusCount: countWhere(isWelcomeBonus),
                welcomeBonusEur: eurWhere(isWelcomeBonus),
                refereeCount: countWhere(isReferee),
                refereeEur: eurWhere(isReferee),
                pendingEur: eurWhere(ne(status, "settled")),
                lastRewardAt: max(assetLogsTable.createdAt).mapWith(
                    assetLogsTable.createdAt
                ),
            })
            .from(assetLogsTable)
            .leftJoin(
                merchantsTable,
                eq(merchantsTable.id, assetLogsTable.merchantId)
            )
            .where(scope)
            .groupBy(
                assetLogsTable.merchantId,
                merchantsTable.name,
                merchantsTable.domain
            )
            .orderBy(desc(sql`SUM(${eur})`));
    }
}
