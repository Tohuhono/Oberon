import type {
  ComponentType,
  OberonReleaseEntry,
  OberonReleaseStatus,
  PageData,
} from "@oberoncms/core"
import {
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"

export const pages = pgTable(
  "pages",
  {
    path: text("path").notNull().primaryKey(),
    componentKey: text("component_key").notNull(),
  },
  (table) => [uniqueIndex("pages_component_key_idx").on(table.componentKey)],
)

export const components = pgTable(
  "components",
  {
    key: text("key").notNull().primaryKey(),
    type: text("type").$type<ComponentType>().notNull().default("page"),
    latestRevisionId: text("latest_revision_id").notNull(),
    publishedRevisionId: text("published_revision_id"),
    publishedData: jsonb("published_data").$type<PageData>(),
    updatedAt: timestamp("updated_at", { mode: "date" }).notNull(),
    updatedBy: text("updated_by").notNull(),
    publishedAt: timestamp("published_at", { mode: "date" }),
    publishedBy: text("published_by"),
  },
  (table) => [index("components_type_idx").on(table.type)],
)

export const revisions = pgTable(
  "revisions",
  {
    componentKey: text("component_key").notNull(),
    revisionId: text("revision_id").notNull(),
    data: jsonb("data").$type<PageData>().notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).notNull(),
    createdBy: text("created_by").notNull(),
  },
  (table) => [primaryKey({ columns: [table.componentKey, table.revisionId] })],
)

export const releases = pgTable("releases", {
  id: text("id").notNull().primaryKey(),
  title: text("title").notNull(),
  status: text("status").$type<OberonReleaseStatus>().notNull(),
  previewSecret: text("preview_secret"),
  entries: jsonb("entries").$type<Record<string, OberonReleaseEntry>>().notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).notNull(),
  createdBy: text("created_by").notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull(),
  updatedBy: text("updated_by").notNull(),
  publishedAt: timestamp("published_at", { mode: "date" }),
  publishedBy: text("published_by"),
})
