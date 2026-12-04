CREATE TABLE `pages` (
	`path` text PRIMARY KEY,
	`component_key` text NOT NULL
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
ALTER TABLE `components` ADD `latest_revision_id` text NOT NULL;--> statement-breakpoint
ALTER TABLE `components` ADD `published_revision_id` text;--> statement-breakpoint
ALTER TABLE `components` ADD `published_data` text;--> statement-breakpoint
ALTER TABLE `components` ADD `published_at` integer;--> statement-breakpoint
ALTER TABLE `components` ADD `published_by` text;--> statement-breakpoint
CREATE UNIQUE INDEX `pages_component_key_idx` ON `pages` (`component_key`);--> statement-breakpoint
ALTER TABLE `components` DROP COLUMN `data`;