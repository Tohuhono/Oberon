CREATE TABLE "pages" (
	"path" text PRIMARY KEY,
	"component_key" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "releases" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"preview_secret" text,
	"entries" jsonb NOT NULL,
	"created_at" timestamp NOT NULL,
	"created_by" text NOT NULL,
	"updated_at" timestamp NOT NULL,
	"updated_by" text NOT NULL,
	"published_at" timestamp,
	"published_by" text
);
--> statement-breakpoint
CREATE TABLE "revisions" (
	"component_key" text,
	"revision_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "revisions_pkey" PRIMARY KEY("component_key","revision_id")
);
--> statement-breakpoint
DROP INDEX "components_key_idx";--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "latest_revision_id" text;--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "published_revision_id" text;--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "published_data" jsonb;--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "published_at" timestamp;--> statement-breakpoint
ALTER TABLE "components" ADD COLUMN "published_by" text;--> statement-breakpoint
INSERT INTO "pages" ("path", "component_key")
SELECT "key", "key" FROM "components" WHERE "type" = 'page';--> statement-breakpoint
INSERT INTO "revisions" ("component_key", "revision_id", "data", "created_at", "created_by")
SELECT "key", '00000000-0000-7000-8000-000000000000', "data", "updated_at", "updated_by" FROM "components";--> statement-breakpoint
UPDATE "components"
SET
	"latest_revision_id" = '00000000-0000-7000-8000-000000000000',
	"published_revision_id" = '00000000-0000-7000-8000-000000000000',
	"published_data" = "data",
	"published_at" = "updated_at",
	"published_by" = "updated_by";--> statement-breakpoint
ALTER TABLE "components" ALTER COLUMN "latest_revision_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "components" DROP COLUMN "data";--> statement-breakpoint
CREATE UNIQUE INDEX "pages_component_key_idx" ON "pages" ("component_key");