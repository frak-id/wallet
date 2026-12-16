import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
    affiliateAttributionTable,
    affiliateBrandTable,
    affiliateSyncStateTable,
} from "../../domain/affiliate/db/schema";
// Import schemas directly from db/schema.ts files to avoid pulling in
// domain contexts (which eagerly instantiate services and repositories)
import { referralLinksTable } from "../../domain/attribution/db/schema";
import {
    billingDocumentCountersTable,
    billingDocumentsTable,
} from "../../domain/billing/db/schema";
import {
    businessAccountsTable,
    businessEmailCodesTable,
    businessSessionsTable,
} from "../../domain/business-auth/db/schema";
import { campaignRulesTable } from "../../domain/campaign/db/schema";
import { gameDrawsTable, gamesTable } from "../../domain/game/db/schema";
import {
    emailVerificationCodesTable,
    identityGroupsTable,
    identityNodesTable,
    installCodesTable,
    recoveryBlobsTable,
} from "../../domain/identity/db/schema";
import {
    instagramAccessTokensTable,
    instagramLinksTable,
    instagramPendingLinksTable,
} from "../../domain/instagram/db/schema";
import {
    merchantAdminsTable,
    merchantOwnershipTransfersTable,
    merchantsTable,
} from "../../domain/merchant/db/schema";
import {
    moneriumConnectionsTable,
    moneriumPendingAuthsTable,
    moneriumTrackedOrdersTable,
} from "../../domain/monerium/db/schema";
import {
    notificationBroadcastsTable,
    notificationSentTable,
    pushTokensTable,
} from "../../domain/notifications/db/schema";
import {
    pairingSignatureRequestTable,
    pairingTable,
} from "../../domain/pairing/db/schema";
import { promotionsTable } from "../../domain/promotion/db/schema";
import {
    merchantWebhooksTable,
    purchaseClaimsTable,
    purchaseItemsTable,
    purchasesTable,
} from "../../domain/purchases/db/schema";
import { referralCodesTable } from "../../domain/referral-code/db/schema";
import {
    assetLogsTable,
    interactionLogsTable,
} from "../../domain/rewards/db/schema";
import { infraMetrics } from "../telemetry/infraMetrics";

const schemaName = process.env.POSTGRES_SCHEMA || "public";

const postgresDb = postgres({
    host: process.env.POSTGRES_HOST,
    port: Number.parseInt(process.env.POSTGRES_PORT ?? "5432", 10),
    database: process.env.POSTGRES_DB,
    username: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    max: 10,
    idle_timeout: 30,
    max_lifetime: 3600,
    connection: {
        search_path: schemaName,
    },
    prepare: false,
});

export const db = drizzle({
    client: postgresDb,
    schema: {
        campaignRulesTable,
        referralLinksTable,
        identityGroupsTable,
        identityNodesTable,
        installCodesTable,
        emailVerificationCodesTable,
        recoveryBlobsTable,
        referralCodesTable,
        merchantsTable,
        merchantAdminsTable,
        merchantOwnershipTransfersTable,
        pushTokensTable,
        notificationBroadcastsTable,
        notificationSentTable,
        merchantWebhooksTable,
        purchaseClaimsTable,
        purchasesTable,
        purchaseItemsTable,
        pairingTable,
        pairingSignatureRequestTable,
        interactionLogsTable,
        assetLogsTable,
        gamesTable,
        gameDrawsTable,
        promotionsTable,
        instagramLinksTable,
        instagramPendingLinksTable,
        instagramAccessTokensTable,
        affiliateBrandTable,
        affiliateAttributionTable,
        affiliateSyncStateTable,
        billingDocumentsTable,
        billingDocumentCountersTable,
        businessAccountsTable,
        businessSessionsTable,
        businessEmailCodesTable,
        moneriumConnectionsTable,
        moneriumPendingAuthsTable,
        moneriumTrackedOrdersTable,
    },
});

/** Postgres transaction handle as passed to `db.transaction(async (tx) => …)`. */
export type PgTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Either the root `db` or a transaction handle — for tx-composable queries. */
export type PgRunner = typeof db | PgTx;

/**
 * Run `task` while holding a Postgres session-level advisory lock identified by
 * `key`, so it runs on a single process at a time across replicas. Returns
 * `{ ran: false }` immediately — without running `task` — when another holder
 * already owns the lock.
 *
 * Lock and unlock must happen on the SAME physical connection (advisory locks
 * are session-scoped), so a connection is reserved out of the pool for the
 * whole task; using the shared `db` would take the lock on one pooled
 * connection and lose it on the next statement.
 */
export async function tryWithAdvisoryLock<T>(
    key: number,
    task: () => Promise<T>,
    lockName: string = `0x${key.toString(16)}`
): Promise<{ ran: true; result: T } | { ran: false }> {
    const connection = await postgresDb.reserve();
    try {
        const [row] = await connection<{ locked: boolean }[]>`
            SELECT pg_try_advisory_lock(${key}) AS locked
        `;
        if (!row?.locked) {
            infraMetrics.advisoryLockContended(lockName);
            return { ran: false };
        }
        infraMetrics.advisoryLockAcquired(lockName);
        const stopHoldTimer = infraMetrics.advisoryLockHoldTimer(lockName);
        try {
            return { ran: true, result: await task() };
        } finally {
            stopHoldTimer();
            await connection`SELECT pg_advisory_unlock(${key})`;
        }
    } finally {
        connection.release();
    }
}

/**
 * Run `task` while holding a session-level advisory lock derived from `name`,
 * waiting for any other holder first. Unlike {@link tryWithAdvisoryLock} it
 * serialises callers instead of skipping them, so the name should be narrow
 * (one subscriber at one merchant), not a whole job.
 */
export async function withAdvisoryLock<T>(
    name: string,
    task: () => Promise<T>
): Promise<T> {
    const connection = await postgresDb.reserve();
    try {
        await connection`SELECT pg_advisory_lock(hashtextextended(${name}, 0))`;
        try {
            return await task();
        } finally {
            await connection`SELECT pg_advisory_unlock(hashtextextended(${name}, 0))`;
        }
    } finally {
        connection.release();
    }
}
