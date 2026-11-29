import type { PgRunner } from "@backend-infrastructure";
import {
    and,
    eq,
    exists,
    gte,
    inArray,
    isNotNull,
    isNull,
    lte,
    notExists,
    or,
    sql,
} from "drizzle-orm";
import { referralLinksTable } from "../../domain/attribution/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import { interactionTypes } from "../../domain/rewards/schemas";

/** How far back a merge looks for purchases that were evaluated without their referrer. */
export const PURCHASE_REQUEUE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** A live link, older than the outer purchase, of a scope `findReferrerForReferee` resolves for its merchant. */
function referrerLinkOfPurchase(runner: PgRunner) {
    return runner
        .select({ one: sql`1` })
        .from(referralLinksTable)
        .where(
            and(
                eq(
                    referralLinksTable.refereeIdentityGroupId,
                    interactionLogsTable.identityGroupId
                ),
                isNull(referralLinksTable.removedAt),
                or(
                    eq(referralLinksTable.scope, "cross_merchant"),
                    eq(
                        referralLinksTable.merchantId,
                        interactionLogsTable.merchantId
                    )
                ),
                lte(
                    referralLinksTable.createdAt,
                    interactionLogsTable.createdAt
                )
            )
        );
}

/** Must run before any row moves: whether the purchase had a referrer is read on its own group. */
export async function findUnreferredPurchases(
    runner: PgRunner,
    groupIds: string[],
    now: Date
): Promise<string[]> {
    const rows = await runner
        .select({ id: interactionLogsTable.id })
        .from(interactionLogsTable)
        .where(
            and(
                inArray(interactionLogsTable.identityGroupId, groupIds),
                eq(interactionLogsTable.type, interactionTypes.purchase),
                isNotNull(interactionLogsTable.processedAt),
                isNull(interactionLogsTable.cancelledAt),
                gte(
                    interactionLogsTable.createdAt,
                    new Date(now.getTime() - PURCHASE_REQUEUE_WINDOW_MS)
                ),
                notExists(
                    runner
                        .select({ one: sql`1` })
                        .from(assetLogsTable)
                        .where(
                            eq(
                                assetLogsTable.interactionLogId,
                                interactionLogsTable.id
                            )
                        )
                ),
                notExists(referrerLinkOfPurchase(runner))
            )
        );
    return rows.map((row) => row.id);
}

/** Hands back to the reward cron the purchases the merged group now has a referrer for. */
export async function requeueReferredPurchases(
    runner: PgRunner,
    interactionIds: string[]
): Promise<number> {
    if (interactionIds.length === 0) return 0;
    const requeued = await runner
        .update(interactionLogsTable)
        .set({ processedAt: null })
        .where(
            and(
                inArray(interactionLogsTable.id, interactionIds),
                isNull(interactionLogsTable.cancelledAt),
                exists(referrerLinkOfPurchase(runner))
            )
        )
        .returning({ id: interactionLogsTable.id });
    return requeued.length;
}
