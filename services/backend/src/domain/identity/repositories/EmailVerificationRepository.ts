import { db, type PgRunner, type PgTx } from "@backend-infrastructure";
import { and, eq, gt, isNull, lt, lte, sql } from "drizzle-orm";
import {
    type EmailVerificationCodeSelect,
    emailVerificationCodesTable,
} from "../db/schema";

// `lockUnconsumed` and `consume` take a tx so they commit atomically with the
// identity-graph writes the verify flow performs alongside them.

export class EmailVerificationRepository {
    async findByGroup(
        groupId: string
    ): Promise<EmailVerificationCodeSelect | null> {
        const result = await db.query.emailVerificationCodesTable.findFirst({
            where: eq(emailVerificationCodesTable.groupId, groupId),
        });
        return result ?? null;
    }

    /**
     * Claim the resend slot in one statement so concurrent sends can't all
     * pass the debounce. A first send inserts the full challenge; a resend only
     * stamps `last_sent_at`, keeping the previous code live until `storeCode`.
     * `false` = the debounce window has not elapsed.
     */
    async claimSendSlot(params: {
        groupId: string;
        email: string;
        code: string;
        expiresAt: Date;
        sentAt: Date;
        lastSentBefore: Date;
    }): Promise<boolean> {
        const table = emailVerificationCodesTable;
        const rows = await db
            .insert(table)
            .values({
                groupId: params.groupId,
                email: params.email,
                code: params.code,
                expiresAt: params.expiresAt,
                lastSentAt: params.sentAt,
            })
            .onConflictDoUpdate({
                target: table.groupId,
                set: { lastSentAt: params.sentAt },
                setWhere: lte(table.lastSentAt, params.lastSentBefore),
            })
            .returning({ id: table.id });
        return rows.length > 0;
    }

    /**
     * Arm the delivered code: resets the target email, attempt counter and any
     * prior consumption.
     */
    async storeCode(params: {
        groupId: string;
        email: string;
        code: string;
        expiresAt: Date;
    }): Promise<void> {
        await db
            .update(emailVerificationCodesTable)
            .set({
                email: params.email,
                code: params.code,
                expiresAt: params.expiresAt,
                attempts: 0,
                consumedAt: null,
            })
            .where(eq(emailVerificationCodesTable.groupId, params.groupId));
    }

    /**
     * Hand back a slot whose email never left: restores the debounce stamp and
     * expires the code if the claim inserted it.
     */
    async releaseSendSlot(params: {
        groupId: string;
        code: string;
        sentAt: Date;
        previousSentAt: Date;
    }): Promise<void> {
        const table = emailVerificationCodesTable;
        await db
            .update(table)
            .set({
                lastSentAt: params.previousSentAt,
                expiresAt: sql`CASE WHEN ${eq(table.code, params.code)} THEN ${sql.param(params.sentAt, table.expiresAt)} ELSE ${table.expiresAt} END`,
            })
            .where(
                and(
                    eq(table.groupId, params.groupId),
                    eq(table.lastSentAt, params.sentAt)
                )
            );
    }

    /**
     * Count a verification attempt before the code is compared: increment and
     * `attempts < max` are one UPDATE, so the cap holds under concurrency.
     * `null` when the challenge is missing, consumed, expired or exhausted.
     */
    async reserveAttempt(params: {
        groupId: string;
        now: Date;
        maxAttempts: number;
    }): Promise<{ email: string; code: string } | null> {
        const table = emailVerificationCodesTable;
        const [row] = await db
            .update(table)
            .set({ attempts: sql`${table.attempts} + 1` })
            .where(
                and(
                    eq(table.groupId, params.groupId),
                    isNull(table.consumedAt),
                    gt(table.expiresAt, params.now),
                    lt(table.attempts, params.maxAttempts)
                )
            )
            .returning({ email: table.email, code: table.code });
        return row ?? null;
    }

    /**
     * Row-lock the still-unconsumed challenge for `code` inside the verify
     * transaction: a concurrent verify blocks here, then finds it consumed.
     * Returns the locked target email, or `null` when nothing was locked.
     */
    async lockUnconsumed(
        params: { groupId: string; code: string },
        tx: PgTx
    ): Promise<{ email: string } | null> {
        const table = emailVerificationCodesTable;
        const [row] = await tx
            .select({ email: table.email })
            .from(table)
            .where(
                and(
                    eq(table.groupId, params.groupId),
                    eq(table.code, params.code),
                    isNull(table.consumedAt)
                )
            )
            .for("update");
        return row ?? null;
    }

    async consume(groupId: string, tx?: PgTx): Promise<void> {
        const runner: PgRunner = tx ?? db;
        await runner
            .update(emailVerificationCodesTable)
            .set({ consumedAt: new Date() })
            .where(eq(emailVerificationCodesTable.groupId, groupId));
    }

    async deleteExpired(): Promise<void> {
        await db
            .delete(emailVerificationCodesTable)
            .where(lt(emailVerificationCodesTable.expiresAt, new Date()));
    }
}
