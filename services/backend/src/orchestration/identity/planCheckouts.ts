import type { PgTx } from "@backend-infrastructure";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import { PLAN_ROW_STATUSES } from "../../domain/rewards/schemas";

/**
 * Reopens the checkouts anchoring the group's subscription plans, so the
 * reward cron syncs each plan once the merge has committed: the merged
 * cycles now count for every plan of the group. Only checkouts of a plan
 * that exists are reopened, so none is evaluated as a new purchase.
 */
export async function reopenPlanCheckouts(
    trx: PgTx,
    identityGroupId: string
): Promise<number> {
    const reopened = await trx
        .update(interactionLogsTable)
        .set({ processedAt: null })
        .where(
            and(
                eq(interactionLogsTable.identityGroupId, identityGroupId),
                isNotNull(interactionLogsTable.processedAt),
                isNull(interactionLogsTable.cancelledAt),
                inArray(
                    interactionLogsTable.id,
                    trx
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
