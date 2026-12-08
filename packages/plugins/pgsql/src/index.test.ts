import { inject, test } from "@dev/vitest"
import { initAdapter } from "@oberoncms/core/adapter"
import { createAdapterTests } from "@oberoncms/testing"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { getDatabaseAdapter } from "./adapter"

declare module "vitest" {
  export interface ProvidedContext {
    pgsqlConnectionString: string
  }
}

createAdapterTests({
  description: "pgsql plugin",
  test,
  getAdapter: async (onCleanup) => {
    const pool = new Pool({
      connectionString: inject("pgsqlConnectionString"),
      max: 1,
    })

    onCleanup(async () => {
      await pool.end()
    })

    const db = drizzle({ client: pool })
    return initAdapter({
      client: { version: 1, components: {} },
      plugins: [() => ({ name: "pgsql", adapter: getDatabaseAdapter(() => db) })],
    })
  },
})
