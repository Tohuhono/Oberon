import { cp, mkdir, readdir, rm } from "node:fs/promises"
import { dirname, resolve } from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "@dev/vitest"
import { createClient, type Client } from "@libsql/client"
import { drizzle } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"

const rootDirectory = resolve(import.meta.dirname, "../../../../../")
const migrationsFolder = resolve(import.meta.dirname, "./migrations")
const preMigrationsFolder = resolve(rootDirectory, ".tmp/development-revisions-pre-migrations")
const sqliteFile = resolve(rootDirectory, ".tmp/development-revisions-migrations.test.db")
const componentStorageMigration = "20261127022632_component_storage"
const revisionsMigration = "20261208110729_revisions_releases"
const initialRevisionId = "00000000-0000-7000-8000-000000000000"

async function preparePreMigrations(excluded: Set<string>) {
  await rm(preMigrationsFolder, { recursive: true, force: true })
  await mkdir(preMigrationsFolder, { recursive: true })

  const entries = await readdir(migrationsFolder)
  for (const entry of entries) {
    if (excluded.has(entry)) continue
    await cp(resolve(migrationsFolder, entry), resolve(preMigrationsFolder, entry), {
      recursive: true,
    })
  }
}

describe("development revisions migration", { tags: ["ai", "issue-389"] }, () => {
  let client: Client

  beforeEach(async () => {
    await mkdir(dirname(sqliteFile), { recursive: true })
    await rm(sqliteFile, { force: true })
    client = createClient({ url: `file:${sqliteFile}` })
  })

  afterEach(async () => {
    await client.close()
    await rm(sqliteFile, { force: true })
    await rm(preMigrationsFolder, { recursive: true, force: true })
  })

  it("backfills pages, components, and revisions from component_storage", async () => {
    await preparePreMigrations(new Set([revisionsMigration]))
    const db = drizzle({ client })

    await migrate(db, { migrationsFolder: preMigrationsFolder })

    const pageData = JSON.stringify({ content: [], root: { props: { title: "About" } }, zones: {} })
    const sharedData = JSON.stringify({
      content: [],
      root: { props: { title: "Banner" } },
      zones: {},
    })
    const updatedAt = Math.floor(Date.parse("2026-12-01T10:00:00.000Z") / 1000)

    await client.execute({
      sql: "INSERT INTO components (key, type, data, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)",
      args: ["/about", "page", pageData, updatedAt, "editor@example.test"],
    })
    await client.execute({
      sql: "INSERT INTO components (key, type, data, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)",
      args: ["/_shared/banner", "shared", sharedData, updatedAt, "editor@example.test"],
    })

    await migrate(db, { migrationsFolder })
    await migrate(db, { migrationsFolder })

    const pagesResult = await client.execute("SELECT path, component_key FROM pages ORDER BY path")
    expect(
      pagesResult.rows.map((row) => ({ path: row.path, componentKey: row.component_key })),
    ).toEqual([{ path: "/about", componentKey: "/about" }])

    const componentsResult = await client.execute(
      "SELECT key, type, latest_revision_id, published_revision_id, published_data, updated_at, updated_by, published_at, published_by FROM components ORDER BY key",
    )
    expect(
      componentsResult.rows.map((row) => ({
        key: row.key,
        type: row.type,
        latestRevisionId: row.latest_revision_id,
        publishedRevisionId: row.published_revision_id,
        publishedData: row.published_data,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
        publishedAt: row.published_at,
        publishedBy: row.published_by,
      })),
    ).toEqual([
      {
        key: "/_shared/banner",
        type: "shared",
        latestRevisionId: initialRevisionId,
        publishedRevisionId: initialRevisionId,
        publishedData: sharedData,
        updatedAt,
        updatedBy: "editor@example.test",
        publishedAt: updatedAt,
        publishedBy: "editor@example.test",
      },
      {
        key: "/about",
        type: "page",
        latestRevisionId: initialRevisionId,
        publishedRevisionId: initialRevisionId,
        publishedData: pageData,
        updatedAt,
        updatedBy: "editor@example.test",
        publishedAt: updatedAt,
        publishedBy: "editor@example.test",
      },
    ])

    const revisionsResult = await client.execute(
      "SELECT component_key, revision_id, data, created_at, created_by FROM revisions ORDER BY component_key",
    )
    expect(
      revisionsResult.rows.map((row) => ({
        componentKey: row.component_key,
        revisionId: row.revision_id,
        data: row.data,
        createdAt: row.created_at,
        createdBy: row.created_by,
      })),
    ).toEqual([
      {
        componentKey: "/_shared/banner",
        revisionId: initialRevisionId,
        data: sharedData,
        createdAt: updatedAt,
        createdBy: "editor@example.test",
      },
      {
        componentKey: "/about",
        revisionId: initialRevisionId,
        data: pageData,
        createdAt: updatedAt,
        createdBy: "editor@example.test",
      },
    ])
  })

  it("upgrades legacy pages through component_storage and revisions_releases", async () => {
    await preparePreMigrations(new Set([componentStorageMigration, revisionsMigration]))
    const db = drizzle({ client })

    await migrate(db, { migrationsFolder: preMigrationsFolder })

    const homeData = JSON.stringify({ content: [], root: { props: { title: "Home" } }, zones: {} })
    const updatedAt = Math.floor(Date.parse("2026-12-01T10:00:00.000Z") / 1000)

    await client.execute({
      sql: "INSERT INTO pages (key, data, updated_at, updated_by) VALUES (?, ?, ?, ?)",
      args: ["/", homeData, updatedAt, "editor@example.test"],
    })

    await migrate(db, { migrationsFolder })

    const pagesResult = await client.execute("SELECT path, component_key FROM pages ORDER BY path")
    expect(
      pagesResult.rows.map((row) => ({ path: row.path, componentKey: row.component_key })),
    ).toEqual([{ path: "/", componentKey: "/" }])

    const revisionsResult = await client.execute(
      "SELECT component_key, revision_id, data, created_at, created_by FROM revisions",
    )
    expect(
      revisionsResult.rows.map((row) => ({
        componentKey: row.component_key,
        revisionId: row.revision_id,
        data: row.data,
        createdAt: row.created_at,
        createdBy: row.created_by,
      })),
    ).toEqual([
      {
        componentKey: "/",
        revisionId: initialRevisionId,
        data: homeData,
        createdAt: updatedAt,
        createdBy: "editor@example.test",
      },
    ])
  })
})
