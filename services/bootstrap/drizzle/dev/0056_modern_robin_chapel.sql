CREATE TABLE "merchant_sdk_activity" (
	"merchant_id" uuid PRIMARY KEY NOT NULL,
	"watch_started_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp,
	"page_check" text,
	"page_checked_at" timestamp,
	"silence_alerted_at" timestamp,
	CONSTRAINT "merchant_sdk_activity_page_check_check" CHECK (("merchant_sdk_activity"."page_check" IS NULL) = ("merchant_sdk_activity"."page_checked_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "merchants" ADD COLUMN "explorer_hidden_at" timestamp;