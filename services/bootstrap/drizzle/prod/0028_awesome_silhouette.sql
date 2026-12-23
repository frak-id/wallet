UPDATE "merchants" SET "explorer_hidden_at" = now() WHERE "explorer_enabled_at" IS NOT NULL AND "explorer_hidden_at" IS NULL AND "id" IN (SELECT "merchant_id" FROM "affiliate_brand");--> statement-breakpoint
DROP TABLE "affiliate_attribution" CASCADE;--> statement-breakpoint
DROP TABLE "affiliate_brand" CASCADE;--> statement-breakpoint
DROP TABLE "affiliate_sync_state" CASCADE;