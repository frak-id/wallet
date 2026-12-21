import { db } from "@backend-infrastructure";
import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { merchantSdkActivityTable, merchantsTable } from "../db/schema";
import type { SdkActivityRecord, SdkPageCheck } from "../sdkActivity";

type SdkActivityRow = typeof merchantSdkActivityTable.$inferSelect;

function toRecord(row: SdkActivityRow): SdkActivityRecord {
    return {
        merchantId: row.merchantId,
        watchStartedAt: row.watchStartedAt,
        lastSeenAt: row.lastSeenAt,
        pageCheck:
            row.pageCheck && row.pageCheckedAt
                ? { result: row.pageCheck, checkedAt: row.pageCheckedAt }
                : null,
        silenceAlertedAt: row.silenceAlertedAt,
    };
}

export type SdkActivityMerchant = {
    id: string;
    name: string;
    domain: string;
    explorerEnabled: boolean;
    explorerHidden: boolean;
};

export class SdkActivityRepository {
    async recordSeen(merchantId: string, at: Date): Promise<void> {
        await db
            .insert(merchantSdkActivityTable)
            .values({ merchantId, lastSeenAt: at })
            .onConflictDoUpdate({
                target: merchantSdkActivityTable.merchantId,
                set: { lastSeenAt: at },
            });
    }

    async startWatchingNewMerchants(now: Date): Promise<void> {
        const missing = await db
            .select({ merchantId: merchantsTable.id })
            .from(merchantsTable)
            .leftJoin(
                merchantSdkActivityTable,
                eq(merchantSdkActivityTable.merchantId, merchantsTable.id)
            )
            .where(isNull(merchantSdkActivityTable.merchantId));
        if (missing.length === 0) return;
        await db
            .insert(merchantSdkActivityTable)
            .values(
                missing.map(({ merchantId }) => ({
                    merchantId,
                    watchStartedAt: now,
                }))
            )
            .onConflictDoNothing();
    }

    async restartWatchUntilLive(
        liveMerchantIds: string[],
        now: Date
    ): Promise<void> {
        await db
            .update(merchantSdkActivityTable)
            .set({ watchStartedAt: now })
            .where(
                and(
                    isNull(merchantSdkActivityTable.lastSeenAt),
                    liveMerchantIds.length > 0
                        ? notInArray(
                              merchantSdkActivityTable.merchantId,
                              liveMerchantIds
                          )
                        : undefined
                )
            );
    }

    async findAllWithMerchant(
        now: Date
    ): Promise<{ record: SdkActivityRecord; merchant: SdkActivityMerchant }[]> {
        const rows = await db
            .select({
                activity: merchantSdkActivityTable,
                id: merchantsTable.id,
                name: merchantsTable.name,
                domain: merchantsTable.domain,
                explorerEnabledAt: merchantsTable.explorerEnabledAt,
                explorerHiddenAt: merchantsTable.explorerHiddenAt,
            })
            .from(merchantsTable)
            .leftJoin(
                merchantSdkActivityTable,
                eq(merchantSdkActivityTable.merchantId, merchantsTable.id)
            );
        return rows.map(
            ({
                activity,
                explorerEnabledAt,
                explorerHiddenAt,
                ...merchant
            }) => ({
                record: activity
                    ? toRecord(activity)
                    : {
                          merchantId: merchant.id,
                          watchStartedAt: now,
                          lastSeenAt: null,
                          pageCheck: null,
                          silenceAlertedAt: null,
                      },
                merchant: {
                    ...merchant,
                    explorerEnabled: explorerEnabledAt !== null,
                    explorerHidden: explorerHiddenAt !== null,
                },
            })
        );
    }

    async savePageCheck(
        merchantId: string,
        { result, checkedAt }: SdkPageCheck
    ): Promise<void> {
        await db
            .update(merchantSdkActivityTable)
            .set({ pageCheck: result, pageCheckedAt: checkedAt })
            .where(eq(merchantSdkActivityTable.merchantId, merchantId));
    }

    async markAlerted(merchantIds: string[], at: Date): Promise<void> {
        if (merchantIds.length === 0) return;
        await db
            .update(merchantSdkActivityTable)
            .set({ silenceAlertedAt: at })
            .where(inArray(merchantSdkActivityTable.merchantId, merchantIds));
    }
}
