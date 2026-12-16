import { sql } from "drizzle-orm";
import {
    bigint,
    index,
    integer,
    jsonb,
    numeric,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import type { Address, Hex } from "viem";
import { customHex } from "../../../utils/drizzle/customTypes";
import type {
    AssetLogRecipientType,
    AssetStatus,
    AssetType,
    CancellationReason,
    InteractionType,
} from "../schemas";
import type { InteractionPayload } from "../types";

export const interactionLogsTable = pgTable(
    "interaction_logs",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        type: text("type").$type<InteractionType>().notNull(),
        identityGroupId: uuid("identity_group_id"),
        merchantId: uuid("merchant_id"),
        externalEventId: text("external_event_id"),
        payload: jsonb("payload").$type<InteractionPayload>().notNull(),
        processedAt: timestamp("processed_at"),
        /**
         * Set when the interaction is voided (e.g. its underlying purchase
         * was refunded/cancelled). Cancelled interactions are skipped by the
         * reward calculator and treated as terminal — no rewards will be
         * minted from them. Companion to `asset_logs.cancellation_reason`.
         */
        cancelledAt: timestamp("cancelled_at"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("interaction_logs_identity_group_idx").on(table.identityGroupId),
        index("interaction_logs_merchant_idx").on(table.merchantId),
        index("interaction_logs_created_at_idx").on(table.createdAt),
        uniqueIndex("interaction_logs_external_event_unique_idx").on(
            table.merchantId,
            table.type,
            table.externalEventId
        ),
        index("interaction_logs_sharing_timestamp_idx")
            .using("btree", sql`((payload->>'sharingTimestamp')::int)`)
            .where(sql`"type" = 'create_referral_link'`),
        index("interaction_logs_game_join_idx")
            .using("btree", sql`(payload->>'gameId')`, table.identityGroupId)
            .where(sql`"type" = 'game_join'`),
        index("interaction_logs_unprocessed_idx")
            .on(table.createdAt)
            .where(
                sql`"processed_at" IS NULL AND "cancelled_at" IS NULL AND "identity_group_id" IS NOT NULL`
            ),
    ]
);

export type InteractionLogInsert = typeof interactionLogsTable.$inferInsert;
export type InteractionLogSelect = typeof interactionLogsTable.$inferSelect;

export const assetLogsTable = pgTable(
    "asset_logs",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        identityGroupId: uuid("identity_group_id").notNull(),
        merchantId: uuid("merchant_id").notNull(),
        campaignRuleId: uuid("campaign_rule_id"),
        /** Set on the Frak-paid boost a promotion adds to a brand reward. */
        promotionId: uuid("promotion_id"),

        assetType: text("asset_type").$type<AssetType>().notNull(),
        amount: numeric("amount", { precision: 36, scale: 18 }).notNull(),
        tokenAddress: customHex("token_address").$type<Address>(),

        recipientType: text("recipient_type")
            .$type<AssetLogRecipientType>()
            .notNull(),
        recipientWallet: customHex("recipient_wallet").$type<Address>(),
        chainDepth: integer("chain_depth"),

        status: text("status")
            .$type<AssetStatus>()
            .notNull()
            .default("pending"),
        statusChangedAt: timestamp("status_changed_at").defaultNow().notNull(),

        referralLinkId: uuid("referral_link_id"),
        interactionLogId: uuid("interaction_log_id"),

        onchainTxHash: customHex("onchain_tx_hash").$type<Hex>(),
        onchainBlock: bigint("onchain_block", { mode: "bigint" }),

        settlementAttempts: integer("settlement_attempts").notNull().default(0),
        lastSettlementError: text("last_settlement_error"),

        createdAt: timestamp("created_at").defaultNow().notNull(),
        settledAt: timestamp("settled_at"),
        expiresAt: timestamp("expires_at"),
        /**
         * Timestamp at which a locked reward becomes eligible for settlement.
         * NULL means no lockup (immediately available, preserves legacy behaviour).
         */
        availableAt: timestamp("available_at"),
        /**
         * Set when status transitions to `cancelled`. Companion to `cancellationReason`.
         */
        cancelledAt: timestamp("cancelled_at"),
        cancellationReason: text(
            "cancellation_reason"
        ).$type<CancellationReason>(),
        /** Set on a held reward: not claimable until `released_at` is set. */
        heldAt: timestamp("held_at"),
        releasedAt: timestamp("released_at"),
        /** 1-based step of a subscription plan; null on any other reward. */
        planStep: integer("plan_step"),
        /** Interaction of the paid cycle a released plan step was released for; null while held. */
        planCycleId: uuid("plan_cycle_id"),
    },
    (table) => [
        index("asset_logs_identity_group_idx").on(table.identityGroupId),
        index("asset_logs_merchant_idx").on(table.merchantId),
        index("asset_logs_campaign_rule_idx").on(table.campaignRuleId),
        index("asset_logs_promotion_idx")
            .on(table.promotionId)
            .where(sql`"promotion_id" IS NOT NULL`),
        index("asset_logs_interaction_log_idx").on(table.interactionLogId),
        index("asset_logs_created_at_idx").on(table.createdAt),
        index("asset_logs_settlement_retry_idx").on(
            table.status,
            table.settlementAttempts
        ),
        index("asset_logs_settlement_pending_idx").on(
            table.status,
            table.assetType,
            table.settlementAttempts,
            table.createdAt
        ),
        index("asset_logs_expires_at_idx").on(table.expiresAt),
        index("asset_logs_pending_expirable_idx")
            .on(table.expiresAt)
            .where(
                sql`"status" IN ('pending', 'bank_depleted') AND "expires_at" IS NOT NULL`
            ),
        index("asset_logs_processing_status_changed_idx")
            .on(table.statusChangedAt)
            .where(sql`"status" = 'processing'`),
        // Held rewards that can still pay: the release pass.
        index("asset_logs_held_idx")
            .on(table.releasedAt)
            .where(
                sql`"held_at" IS NOT NULL AND "status" IN ('pending', 'bank_depleted')`
            ),
        // One live row per step of a subscription plan: a re-arm cannot duplicate one.
        uniqueIndex("asset_logs_plan_step_live_idx")
            .on(
                table.interactionLogId,
                table.campaignRuleId,
                table.recipientType,
                table.planStep
            )
            .where(
                sql`"plan_step" IS NOT NULL AND "status" IN ('pending', 'processing', 'settled', 'bank_depleted')`
            ),
        // One live welcome bonus per (user, merchant): the claim guard across
        // concurrent reward workers. Boosts sit on the Frak merchant, one per brand.
        uniqueIndex("asset_logs_welcome_bonus_live_idx")
            .on(table.identityGroupId, table.merchantId)
            .where(
                sql`"recipient_type" = 'welcome_bonus' AND "promotion_id" IS NULL AND "status" IN ('pending', 'processing', 'settled', 'bank_depleted')`
            ),
    ]
);

/** A reserved plan step not earned yet: money nobody can count on, so it is no spend nor pending. */
export const unearnedPlanStep = sql`(${assetLogsTable.planStep} IS NOT NULL AND ${assetLogsTable.heldAt} IS NOT NULL AND ${assetLogsTable.releasedAt} IS NULL)`;

export type AssetLogInsert = typeof assetLogsTable.$inferInsert;
export type AssetLogSelect = typeof assetLogsTable.$inferSelect;
