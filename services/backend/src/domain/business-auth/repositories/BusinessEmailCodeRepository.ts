import { db } from "@backend-infrastructure";
import { and, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
    type BusinessEmailCodePurpose,
    type BusinessEmailCodeSelect,
    businessEmailCodesTable,
} from "../db/schema";

const codeRow = (accountId: string, purpose: BusinessEmailCodePurpose) =>
    and(
        eq(businessEmailCodesTable.accountId, accountId),
        eq(businessEmailCodesTable.purpose, purpose)
    );

export class BusinessEmailCodeRepository {
    async find(
        accountId: string,
        purpose: BusinessEmailCodePurpose
    ): Promise<BusinessEmailCodeSelect | null> {
        const result = await db.query.businessEmailCodesTable.findFirst({
            where: codeRow(accountId, purpose),
        });
        return result ?? null;
    }

    /**
     * Claim a send slot in one statement so concurrent sends can't all pass the
     * debounce + hourly cap. A first send inserts the full challenge; a resend
     * only stamps the send fields, keeping the previous code live until
     * `storeCode` runs. `false` = the slot was not free.
     */
    async claimSendSlot(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        codeHash: string;
        expiresAt: Date;
        sentAt: Date;
        lastSentBefore: Date;
        windowStartedBefore: Date;
        maxSendsPerWindow: number;
    }): Promise<boolean> {
        const table = businessEmailCodesTable;
        const windowElapsed = lte(
            table.sendWindowStartedAt,
            params.windowStartedBefore
        );
        const rows = await db
            .insert(table)
            .values({
                accountId: params.accountId,
                purpose: params.purpose,
                codeHash: params.codeHash,
                expiresAt: params.expiresAt,
                lastSentAt: params.sentAt,
                sendCount: 1,
                sendWindowStartedAt: params.sentAt,
            })
            .onConflictDoUpdate({
                target: [table.accountId, table.purpose],
                set: {
                    lastSentAt: params.sentAt,
                    sendCount: sql`CASE WHEN ${windowElapsed} THEN 1 ELSE ${table.sendCount} + 1 END`,
                    sendWindowStartedAt: sql`CASE WHEN ${windowElapsed} THEN excluded.send_window_started_at ELSE ${table.sendWindowStartedAt} END`,
                },
                setWhere: and(
                    lte(table.lastSentAt, params.lastSentBefore),
                    or(
                        windowElapsed,
                        lt(table.sendCount, params.maxSendsPerWindow)
                    )
                ),
            })
            .returning({ id: table.id });
        return rows.length > 0;
    }

    /** Arm the delivered code: resets the attempt counter and consumption. */
    async storeCode(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        codeHash: string;
        expiresAt: Date;
    }): Promise<void> {
        await db
            .update(businessEmailCodesTable)
            .set({
                codeHash: params.codeHash,
                expiresAt: params.expiresAt,
                attempts: 0,
                consumedAt: null,
            })
            .where(codeRow(params.accountId, params.purpose));
    }

    /**
     * Hand back a slot whose email never left: restores the debounce stamp,
     * refunds the hourly count, and expires the code if the claim inserted it.
     */
    async releaseSendSlot(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        codeHash: string;
        sentAt: Date;
        previousSentAt: Date;
    }): Promise<void> {
        const table = businessEmailCodesTable;
        await db
            .update(table)
            .set({
                lastSentAt: params.previousSentAt,
                sendCount: sql`greatest(${table.sendCount} - 1, 0)`,
                expiresAt: sql`CASE WHEN ${eq(table.codeHash, params.codeHash)} THEN ${sql.param(params.sentAt, table.expiresAt)} ELSE ${table.expiresAt} END`,
            })
            .where(
                and(
                    codeRow(params.accountId, params.purpose),
                    eq(table.lastSentAt, params.sentAt)
                )
            );
    }

    /**
     * Count a verification attempt before the code is compared: the cap holds
     * under concurrency because the increment and the `attempts < max` check
     * are one UPDATE. Returns the hash to compare, or `null` when the code is
     * missing, consumed, expired or out of attempts.
     */
    async reserveAttempt(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        now: Date;
        maxAttempts: number;
    }): Promise<{ codeHash: string } | null> {
        const table = businessEmailCodesTable;
        const [row] = await db
            .update(table)
            .set({ attempts: sql`${table.attempts} + 1` })
            .where(
                and(
                    codeRow(params.accountId, params.purpose),
                    isNull(table.consumedAt),
                    gt(table.expiresAt, params.now),
                    lt(table.attempts, params.maxAttempts)
                )
            )
            .returning({ codeHash: table.codeHash });
        return row ?? null;
    }

    /**
     * Single-use consumption: only the call that flips `consumed_at` gets
     * `true`, and a resend that replaced the code in between makes it a no-op.
     */
    async consume(params: {
        accountId: string;
        purpose: BusinessEmailCodePurpose;
        codeHash: string;
    }): Promise<boolean> {
        const rows = await db
            .update(businessEmailCodesTable)
            .set({ consumedAt: new Date() })
            .where(
                and(
                    codeRow(params.accountId, params.purpose),
                    isNull(businessEmailCodesTable.consumedAt),
                    eq(businessEmailCodesTable.codeHash, params.codeHash)
                )
            )
            .returning({ id: businessEmailCodesTable.id });
        return rows.length > 0;
    }

    async deleteExpired(): Promise<void> {
        await db
            .delete(businessEmailCodesTable)
            .where(lt(businessEmailCodesTable.expiresAt, new Date()));
    }
}
