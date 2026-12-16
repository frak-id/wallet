-- Carried by hand from dev/0053_end_frak_referral_links (data-only, invisible to db:generate).
-- Frak is now every app user's implicit referrer, so its stored cross-merchant links would hide the welcome bonus and block friend codes.
UPDATE "referral_links" SET "removed_at" = now(), "end_reason" = 'removed' WHERE "scope" = 'cross_merchant' AND "referrer_identity_group_id" = '00000000-0000-4000-8000-00000000f4a4' AND "removed_at" IS NULL;--> statement-breakpoint
CREATE TABLE "promotions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"multiplier" numeric(6, 3) NOT NULL,
	"recipients" text[] NOT NULL,
	"merchant_ids" uuid[],
	"starts_at" timestamp NOT NULL,
	"ends_at" timestamp NOT NULL,
	"budget" numeric(18, 6) NOT NULL,
	"budget_used" numeric(18, 6) DEFAULT 0 NOT NULL,
	"disabled_at" timestamp,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "promotions_window_check" CHECK ("ends_at" > "starts_at"),
	CONSTRAINT "promotions_multiplier_check" CHECK ("multiplier" > 1),
	CONSTRAINT "promotions_budget_check" CHECK ("budget" > 0 AND "budget_used" >= 0 AND "budget_used" <= "budget"),
	CONSTRAINT "promotions_recipients_check" CHECK (cardinality("recipients") > 0)
);
--> statement-breakpoint
DROP INDEX "asset_logs_welcome_bonus_live_idx";--> statement-breakpoint
ALTER TABLE "asset_logs" ADD COLUMN "promotion_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "promotions_code_idx" ON "promotions" USING btree ("code");--> statement-breakpoint
CREATE INDEX "promotions_ends_at_idx" ON "promotions" USING btree ("ends_at");--> statement-breakpoint
CREATE INDEX "asset_logs_promotion_idx" ON "asset_logs" USING btree ("promotion_id") WHERE "promotion_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_logs_welcome_bonus_live_idx" ON "asset_logs" USING btree ("identity_group_id","merchant_id") WHERE "recipient_type" = 'welcome_bonus' AND "promotion_id" IS NULL AND "status" IN ('pending', 'processing', 'settled', 'bank_depleted');