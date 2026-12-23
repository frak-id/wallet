CREATE TABLE `banned_authenticators` (
	`authenticator_id` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);