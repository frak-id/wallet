ALTER TABLE "merchant_webhooks" ADD COLUMN "subscription_provider" text;--> statement-breakpoint
ALTER TABLE "merchant_webhooks" ADD COLUMN "subscription_credentials" text;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "ordered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "subscription" jsonb;--> statement-breakpoint
ALTER TABLE "asset_logs" ADD COLUMN "plan_step" integer;--> statement-breakpoint
ALTER TABLE "asset_logs" ADD COLUMN "plan_cycle_id" uuid;--> statement-breakpoint
CREATE INDEX "purchases_webhook_customer_idx" ON "purchases" USING btree ("webhook_id","external_customer_id");--> statement-breakpoint
CREATE INDEX "purchases_subscription_pending_idx" ON "purchases" USING btree ("created_at") WHERE "subscription"->>'state' = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "asset_logs_plan_step_live_idx" ON "asset_logs" USING btree ("interaction_log_id","campaign_rule_id","recipient_type","plan_step") WHERE "plan_step" IS NOT NULL AND "status" IN ('pending', 'processing', 'settled', 'bank_depleted');