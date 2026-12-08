CREATE TABLE "components" (
	"key" text PRIMARY KEY,
	"type" text DEFAULT 'page' NOT NULL,
	"latest_revision_id" text NOT NULL,
	"published_revision_id" text,
	"published_data" jsonb,
	"updated_at" timestamp NOT NULL,
	"updated_by" text NOT NULL,
	"published_at" timestamp,
	"published_by" text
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
INSERT INTO "components" ("key", "type", "latest_revision_id", "published_revision_id", "published_data", "updated_at", "updated_by", "published_at", "published_by")
SELECT "key", 'page', '00000000-0000-7000-8000-000000000000', '00000000-0000-7000-8000-000000000000', "data", "updated_at", "updated_by", "updated_at", "updated_by" FROM "pages";--> statement-breakpoint
INSERT INTO "revisions" ("component_key", "revision_id", "data", "created_at", "created_by")
SELECT "key", '00000000-0000-7000-8000-000000000000', "data", "updated_at", "updated_by" FROM "pages";--> statement-breakpoint
DROP INDEX "pages_key_idx";--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "path" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "component_key" text;--> statement-breakpoint
UPDATE "pages" SET "path" = "key", "component_key" = "key";--> statement-breakpoint
ALTER TABLE "pages" ALTER COLUMN "path" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ALTER COLUMN "component_key" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" DROP COLUMN "key";--> statement-breakpoint
ALTER TABLE "pages" DROP COLUMN "data";--> statement-breakpoint
ALTER TABLE "pages" DROP COLUMN "updated_at";--> statement-breakpoint
ALTER TABLE "pages" DROP COLUMN "updated_by";--> statement-breakpoint
ALTER TABLE "pages" ADD PRIMARY KEY ("path");--> statement-breakpoint
CREATE INDEX "components_type_idx" ON "components" ("type");--> statement-breakpoint
CREATE UNIQUE INDEX "pages_component_key_idx" ON "pages" ("component_key");