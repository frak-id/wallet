import { sql } from "drizzle-orm";
import {
    check,
    index,
    numeric,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import type { PromotionRecipient } from "../schemas";

/**
 * A Frak promotional period: between `starts_at` and `ends_at`, the rewards of
 * the targeted brands are multiplied, the extra paid by the Frak bank up to `budget`.
 */
export const promotionsTable = pgTable(
    "promotions",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        code: text("code").notNull(),
        name: text("name").notNull(),
        multiplier: numeric("multiplier", {
            precision: 6,
            scale: 3,
            mode: "number",
        }).notNull(),
        recipients: text("recipients")
            .array()
            .$type<PromotionRecipient[]>()
            .notNull(),
        /** NULL boosts every brand listed on the explorer. */
        merchantIds: uuid("merchant_ids").array(),
        startsAt: timestamp("starts_at").notNull(),
        endsAt: timestamp("ends_at").notNull(),
        /** In the Frak merchant's reward token (EURe), like the boosts it caps. */
        budget: numeric("budget", {
            precision: 18,
            scale: 6,
            mode: "number",
        }).notNull(),
        budgetUsed: numeric("budget_used", {
            precision: 18,
            scale: 6,
            mode: "number",
        })
            .notNull()
            .default(0),
        disabledAt: timestamp("disabled_at"),
        createdBy: text("created_by"),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at").defaultNow().notNull(),
    },
    (table) => [
        uniqueIndex("promotions_code_idx").on(table.code),
        index("promotions_ends_at_idx").on(table.endsAt),
        check("promotions_window_check", sql`"ends_at" > "starts_at"`),
        check("promotions_multiplier_check", sql`"multiplier" > 1`),
        check(
            "promotions_budget_check",
            sql`"budget" > 0 AND "budget_used" >= 0 AND "budget_used" <= "budget"`
        ),
        check(
            "promotions_recipients_check",
            sql`cardinality("recipients") > 0`
        ),
    ]
);

export type PromotionInsert = typeof promotionsTable.$inferInsert;
export type PromotionSelect = typeof promotionsTable.$inferSelect;
