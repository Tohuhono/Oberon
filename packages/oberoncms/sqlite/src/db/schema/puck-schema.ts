import type {
  ComponentType,
  OberonReleaseEntry,
  OberonReleaseStatus,
  PageData,
} from "@oberoncms/core"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

export const pages = sqliteTable(
  "pages",
  {
    path: text("path").notNull().primaryKey(),
    componentKey: text("component_key").notNull(),
  },
  (table) => [uniqueIndex("pages_component_key_idx").on(table.componentKey)],
)

export const components = sqliteTable(
  "components",
  {
    key: text("key").notNull().primaryKey(),
    type: text("type").$type<ComponentType>().notNull().default("page"),
    latestRevisionId: text("latest_revision_id").notNull(),
    publishedRevisionId: text("published_revision_id"),
    publishedData: text("published_data", { mode: "json" }).$type<PageData>(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
    updatedBy: text("updated_by").notNull(),
    publishedAt: integer("published_at", { mode: "timestamp" }),
    publishedBy: text("published_by"),
  },
  (table) => [index("components_type_idx").on(table.type)],
)

export const revisions = sqliteTable(
  "revisions",
  {
    componentKey: text("component_key").notNull(),
    revisionId: text("revision_id").notNull(),
    data: text("data", { mode: "json" }).$type<PageData>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
    createdBy: text("created_by").notNull(),
  },
  (table) => [primaryKey({ columns: [table.componentKey, table.revisionId] })],
)

export const releases = sqliteTable("releases", {
  id: text("id").notNull().primaryKey(),
  title: text("title").notNull(),
  status: text("status").$type<OberonReleaseStatus>().notNull(),
  previewSecret: text("preview_secret"),
  entries: text("entries", { mode: "json" }).$type<Record<string, OberonReleaseEntry>>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  createdBy: text("created_by").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  updatedBy: text("updated_by").notNull(),
  publishedAt: integer("published_at", { mode: "timestamp" }),
  publishedBy: text("published_by"),
})
