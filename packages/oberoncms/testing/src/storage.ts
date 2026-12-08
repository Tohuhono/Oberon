import { mkdir, rm } from "fs/promises"
import { dirname, resolve } from "path"

import { createClient } from "@libsql/client"
import type { OberonAdapter } from "@oberoncms/core"
import { initAdapter } from "@oberoncms/core/adapter"
import { getDatabaseAdapter, migrate } from "@oberoncms/sqlite/adapter"
import { drizzle } from "drizzle-orm/libsql"

type OnCleanup = (callback: () => Promise<void>) => void

const migrationsFolder = resolve(
  import.meta.dirname,
  "../../../plugins/development/src/db/migrations",
)

export function createStorageAdapterFactory({ sqliteFile }: { sqliteFile: string }) {
  return async (onCleanup: OnCleanup): Promise<OberonAdapter> => {
    await mkdir(dirname(sqliteFile), { recursive: true })
    await rm(sqliteFile, { force: true })

    const client = createClient({ url: `file:${sqliteFile}` })
    const db = drizzle({ client })

    await migrate(db, { migrationsFolder })

    onCleanup(async () => {
      await client.close()
      await rm(sqliteFile, { force: true })
    })

    return initAdapter({
      client: { version: 1, components: {} },
      plugins: [() => ({ name: "sqlite", adapter: getDatabaseAdapter(() => db) })],
    })
  }
}
