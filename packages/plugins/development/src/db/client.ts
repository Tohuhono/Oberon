import { mkdir } from "node:fs/promises"
import { dirname } from "node:path"

import { createClient } from "@libsql/client"
// import type from here as
import type { Client } from "@libsql/core/api"
import { drizzle } from "drizzle-orm/libsql"
import { sql } from "drizzle-orm/sql"

declare global {
  var oberonDb: Client
}

const url = process.env.SQLITE_FILE || "file:.oberon/db/oberon.db"
const databasePath = url.startsWith("file:") ? url.slice("file:".length) : undefined

// ensure there is only one database client
const getGlobalClient: () => Client = () =>
  globalThis.oberonDb || (globalThis.oberonDb = createClient({ url, timeout: 5000 }))

export const getClient = () => drizzle({ client: getGlobalClient() })

export async function initialise() {
  if (databasePath) {
    await mkdir(dirname(databasePath), { recursive: true })
  }

  await getClient().run(sql`PRAGMA journal_mode=WAL;`)
  await getClient().run(sql`PRAGMA busy_timeout=5000;`)
}
