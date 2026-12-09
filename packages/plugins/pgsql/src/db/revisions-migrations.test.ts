import { cp, mkdir, readdir, rm } from "node:fs/promises"
import { resolve } from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "@dev/vitest"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"

const rootDirectory = resolve(import.meta.dirname, "../../../../../")
const migrationsFolder = resolve(import.meta.dirname, "./migrations")
const preMigrationsFolder = resolve(rootDirectory, ".tmp/pgsql-revisions-pre-migrations")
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

describe("pgsql revisions migration", { tags: ["ai", "issue-389"] }, () => {
  let client: PGlite

  beforeEach(() => {
    client = new PGlite()
  })

  afterEach(async () => {
    await client.close()
    await rm(preMigrationsFolder, { recursive: true, force: true })
  })

  it(
    "upgrades legacy pages through component_storage and revisions_releases",
    { timeout: 30_000 },
    async () => {
      await preparePreMigrations(new Set([componentStorageMigration, revisionsMigration]))
      const db = drizzle({ client })

      await migrate(db, { migrationsFolder: preMigrationsFolder })

      const homeData = { content: [], root: { props: { title: "Home" } }, zones: {} }
      const updatedAt = "2026-12-01T10:00:00.000Z"

      await client.query(
        `INSERT INTO "pages" ("key", "data", "updated_at", "updated_by") VALUES ($1, $2::jsonb, $3::timestamp, $4)`,
        ["/", JSON.stringify(homeData), updatedAt, "editor@example.test"],
      )

      await migrate(db, { migrationsFolder })

      const pagesResult = await client.query<{ path: string; component_key: string }>(
        `SELECT "path", "component_key" FROM "pages" ORDER BY "path"`,
      )
      expect(pagesResult.rows).toEqual([{ path: "/", component_key: "/" }])

      const revisionsResult = await client.query<{
        component_key: string
        revision_id: string
        data: unknown
        created_by: string
      }>(`SELECT "component_key", "revision_id", "data", "created_by" FROM "revisions"`)
      expect(revisionsResult.rows).toEqual([
        {
          component_key: "/",
          revision_id: initialRevisionId,
          data: homeData,
          created_by: "editor@example.test",
        },
      ])
    },
  )
})
