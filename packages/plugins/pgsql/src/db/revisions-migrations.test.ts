import { cp, mkdir, readdir, rm } from "node:fs/promises"
import { resolve } from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "@dev/vitest"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"

const rootDirectory = resolve(import.meta.dirname, "../../../../../")
const migrationsFolder = resolve(import.meta.dirname, "./migrations")
const preMigrationsFolder = resolve(rootDirectory, ".tmp/pgsql-revisions-pre-migrations")
const targetMigration = "20261208061201_revisions_releases"
const initialRevisionId = "00000000-0000-7000-8000-000000000000"

describe("pgsql revisions migration", { tags: ["ai", "issue-389"] }, () => {
  let client: PGlite

  beforeEach(async () => {
    await rm(preMigrationsFolder, { recursive: true, force: true })
    await mkdir(preMigrationsFolder, { recursive: true })

    const entries = await readdir(migrationsFolder)
    for (const entry of entries) {
      if (entry === targetMigration) continue
      await cp(resolve(migrationsFolder, entry), resolve(preMigrationsFolder, entry), {
        recursive: true,
      })
    }

    client = new PGlite()
  })

  afterEach(async () => {
    await client.close()
    await rm(preMigrationsFolder, { recursive: true, force: true })
  })

  it(
    "backfills pages, components, and revisions from legacy pages",
    { timeout: 30_000 },
    async () => {
      const db = drizzle({ client })

      await migrate(db, { migrationsFolder: preMigrationsFolder })

      const homeData = { content: [], root: { props: { title: "Home" } }, zones: {} }
      const aboutData = { content: [], root: { props: { title: "About" } }, zones: {} }
      const updatedAt = "2026-12-01T10:00:00.000Z"

      await client.query(
        `INSERT INTO "pages" ("key", "data", "updated_at", "updated_by") VALUES ($1, $2::jsonb, $3::timestamp, $4)`,
        ["/", JSON.stringify(homeData), updatedAt, "editor@example.test"],
      )
      await client.query(
        `INSERT INTO "pages" ("key", "data", "updated_at", "updated_by") VALUES ($1, $2::jsonb, $3::timestamp, $4)`,
        ["/about", JSON.stringify(aboutData), updatedAt, "editor@example.test"],
      )

      await migrate(db, { migrationsFolder })
      await migrate(db, { migrationsFolder })

      const pagesResult = await client.query<{ path: string; component_key: string }>(
        `SELECT "path", "component_key" FROM "pages" ORDER BY "path"`,
      )
      expect(pagesResult.rows).toEqual([
        { path: "/", component_key: "/" },
        { path: "/about", component_key: "/about" },
      ])

      const componentsResult = await client.query<{
        key: string
        type: string
        latest_revision_id: string
        published_revision_id: string
        published_data: unknown
        updated_by: string
        published_by: string
      }>(
        `SELECT "key", "type", "latest_revision_id", "published_revision_id", "published_data", "updated_by", "published_by" FROM "components" ORDER BY "key"`,
      )
      expect(componentsResult.rows).toEqual([
        {
          key: "/",
          type: "page",
          latest_revision_id: initialRevisionId,
          published_revision_id: initialRevisionId,
          published_data: homeData,
          updated_by: "editor@example.test",
          published_by: "editor@example.test",
        },
        {
          key: "/about",
          type: "page",
          latest_revision_id: initialRevisionId,
          published_revision_id: initialRevisionId,
          published_data: aboutData,
          updated_by: "editor@example.test",
          published_by: "editor@example.test",
        },
      ])

      const revisionsResult = await client.query<{
        component_key: string
        revision_id: string
        data: unknown
        created_by: string
      }>(
        `SELECT "component_key", "revision_id", "data", "created_by" FROM "revisions" ORDER BY "component_key"`,
      )
      expect(revisionsResult.rows).toEqual([
        {
          component_key: "/",
          revision_id: initialRevisionId,
          data: homeData,
          created_by: "editor@example.test",
        },
        {
          component_key: "/about",
          revision_id: initialRevisionId,
          data: aboutData,
          created_by: "editor@example.test",
        },
      ])
    },
  )
})
