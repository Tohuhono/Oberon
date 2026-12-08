import "server-cli-only"
import { toDatabaseHooks } from "@oberoncms/core"

export { migrate } from "drizzle-orm/libsql/migrator"

import type { DatabaseClient } from "./db/client"
import { getDatabaseAdapter } from "./db/database-adapter"

export function getAdapter(getClient: () => DatabaseClient) {
  return getDatabaseAdapter(getClient)
}

export function getAdapterHooks(getClient: () => DatabaseClient) {
  return toDatabaseHooks(getDatabaseAdapter(getClient))
}
