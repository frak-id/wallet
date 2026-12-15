-- Frak is now every app user's implicit referrer, so its stored cross-merchant links would hide the welcome bonus and block friend codes.
UPDATE "referral_links" SET "removed_at" = now(), "end_reason" = 'removed' WHERE "scope" = 'cross_merchant' AND "referrer_identity_group_id" = '00000000-0000-4000-8000-00000000f4a4' AND "removed_at" IS NULL;
