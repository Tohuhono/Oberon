import { mkdir, rm } from "fs/promises"
import { dirname, resolve } from "path"

import { fromPartial, test, vi } from "@dev/vitest"
import { createClient, type Client } from "@libsql/client"
import type { OberonAdapter } from "@oberoncms/core"
import { initAdapter } from "@oberoncms/core/adapter"
import { getDatabaseAdapter } from "@oberoncms/sqlite/adapter"
import { createAdapterTests } from "@oberoncms/testing"
import { drizzle } from "drizzle-orm/libsql"

const rootDirectory = resolve(import.meta.dirname, "../../../..")

const sqliteFile = resolve(rootDirectory, ".tmp/turso-plugin-unit-tests.db")

async function getTursoAdapter(
  onCleanup: (callback: () => Promise<void>) => void,
): Promise<OberonAdapter> {
  await mkdir(dirname(sqliteFile), { recursive: true })
  await rm(sqliteFile, { force: true })

  vi.stubEnv("USE_DEVELOPMENT_DATABASE", "false")
  vi.resetModules()

  const client: Client = createClient({ url: `file:${sqliteFile}` })
  const db = drizzle({ client })

  vi.doMock("./db/client", () => ({
    getClient: () => db,
  }))

  const { plugin } = await import("./index")

  const tursoPlugin = plugin({ getAdapter: () => fromPartial({}), phase: "bootstrap" })

  await tursoPlugin.bootstrap?.()

  onCleanup(async () => {
    vi.unstubAllEnvs()
    vi.doUnmock("./db/client")
    await client.close()
    await rm(sqliteFile, { force: true })
  })

  return initAdapter({
    client: { version: 1, components: {} },
    plugins: [() => ({ name: "turso", adapter: getDatabaseAdapter(() => db) })],
  })
}

createAdapterTests({
  description: "turso plugin",
  test,
  getAdapter: getTursoAdapter,
})
