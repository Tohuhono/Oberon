CREATE TABLE `components` (
	`key` text PRIMARY KEY,
	`type` text DEFAULT 'page' NOT NULL,
	`latest_revision_id` text NOT NULL,
	`published_revision_id` text,
	`published_data` text,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL,
	`published_at` integer,
	`published_by` text
);
--> statement-breakpoint
CREATE TABLE `releases` (
	`id` text PRIMARY KEY,
	`title` text NOT NULL,
	`status` text NOT NULL,
	`preview_secret` text,
	`entries` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text NOT NULL,
	`published_at` integer,
	`published_by` text
);
--> statement-breakpoint
CREATE TABLE `revisions` (
	`component_key` text NOT NULL,
	`revision_id` text NOT NULL,
	`data` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	CONSTRAINT `revisions_pk` PRIMARY KEY(`component_key`, `revision_id`)
);
--> statement-breakpoint
INSERT INTO `components` (`key`, `type`, `latest_revision_id`, `published_revision_id`, `published_data`, `updated_at`, `updated_by`, `published_at`, `published_by`)
SELECT `key`, 'page', '00000000-0000-7000-8000-000000000000', '00000000-0000-7000-8000-000000000000', `data`, `updated_at`, `updated_by`, `updated_at`, `updated_by` FROM `pages`;--> statement-breakpoint
INSERT INTO `revisions` (`component_key`, `revision_id`, `data`, `created_at`, `created_by`)
SELECT `key`, '00000000-0000-7000-8000-000000000000', `data`, `updated_at`, `updated_by` FROM `pages`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_pages` (
	`path` text PRIMARY KEY,
	`component_key` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_pages` (`path`, `component_key`) SELECT `key`, `key` FROM `pages`;--> statement-breakpoint
DROP TABLE `pages`;--> statement-breakpoint
ALTER TABLE `__new_pages` RENAME TO `pages`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `pages_component_key_idx` ON `pages` (`component_key`);--> statement-breakpoint
CREATE INDEX `components_type_idx` ON `components` (`type`);