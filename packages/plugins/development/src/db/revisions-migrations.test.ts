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
const targetMigration = "20261204195110_revisions_releases"

describe("development revisions migration", { tags: ["ai", "issue-389"] }, () => {
  let client: Client

  beforeEach(async () => {
    await rm(preMigrationsFolder, { recursive: true, force: true })
    await mkdir(preMigrationsFolder, { recursive: true })
    await mkdir(dirname(sqliteFile), { recursive: true })
    await rm(sqliteFile, { force: true })

    const entries = await readdir(migrationsFolder)
    for (const entry of entries) {
      if (entry === targetMigration) continue
      await cp(resolve(migrationsFolder, entry), resolve(preMigrationsFolder, entry), {
        recursive: true,
      })
    }

    client = createClient({ url: `file:${sqliteFile}` })
  })

  afterEach(async () => {
    await client.close()
    await rm(sqliteFile, { force: true })
    await rm(preMigrationsFolder, { recursive: true, force: true })
  })

  it("backfills pages, revisions, and published fields for existing components", async () => {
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

    const pagesResult = await client.execute("SELECT path, component_key FROM pages ORDER BY path")
    expect(
      pagesResult.rows.map((row) => ({ path: row.path, componentKey: row.component_key })),
    ).toEqual([{ path: "/about", componentKey: "/about" }])

    const componentsResult = await client.execute(
      "SELECT key, type, latest_revision_id, published_revision_id, published_data, published_at, published_by FROM components ORDER BY key",
    )
    expect(
      componentsResult.rows.map((row) => ({
        key: row.key,
        type: row.type,
        latestRevisionId: row.latest_revision_id,
        publishedRevisionId: row.published_revision_id,
        publishedData: row.published_data,
        publishedAt: row.published_at,
        publishedBy: row.published_by,
      })),
    ).toEqual([
      {
        key: "/_shared/banner",
        type: "shared",
        latestRevisionId: "00000000-0000-7000-8000-000000000000",
        publishedRevisionId: "00000000-0000-7000-8000-000000000000",
        publishedData: sharedData,
        publishedAt: updatedAt,
        publishedBy: "editor@example.test",
      },
      {
        key: "/about",
        type: "page",
        latestRevisionId: "00000000-0000-7000-8000-000000000000",
        publishedRevisionId: "00000000-0000-7000-8000-000000000000",
        publishedData: pageData,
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
        revisionId: "00000000-0000-7000-8000-000000000000",
        data: sharedData,
        createdAt: updatedAt,
        createdBy: "editor@example.test",
      },
      {
        componentKey: "/about",
        revisionId: "00000000-0000-7000-8000-000000000000",
        data: pageData,
        createdAt: updatedAt,
        createdBy: "editor@example.test",
      },
    ])
  })
})
