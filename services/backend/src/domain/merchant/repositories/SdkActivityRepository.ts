import { db } from "@backend-infrastructure";
import { eq, inArray, isNull } from "drizzle-orm";
import { merchantSdkActivityTable, merchantsTable } from "../db/schema";
import type { SdkPageCheck } from "../sdkActivity";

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
