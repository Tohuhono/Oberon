import { mkdir, rm } from "fs/promises"
import { resolve } from "path"

import { expect, test, fromPartial, vi } from "@dev/vitest"
import { type OberonAdapter } from "@oberoncms/core"
import { initAdapter } from "@oberoncms/core/adapter"
import { getDatabaseAdapter } from "@oberoncms/sqlite/adapter"
import { createAdapterTests } from "@oberoncms/testing"
import { sql } from "drizzle-orm/sql"

const rootDirectory = resolve(import.meta.dirname, "../../../../")

async function closeDevelopmentClient() {
  const client = Reflect.get(globalThis, "oberonDb")

  if (
    client &&
    typeof client === "object" &&
    "close" in client &&
    typeof client.close === "function"
  ) {
    client.close()
  }

  Reflect.deleteProperty(globalThis, "oberonDb")
}

const sqliteDirectory = resolve(rootDirectory, ".tmp/development-plugin-unit-tests")
const sqliteFile = resolve(sqliteDirectory, "oberon.db")
const sqliteUrl = `file:${sqliteFile}`

async function getDevelopmentAdapter(
  onCleanup: (callback: () => Promise<void>) => void,
): Promise<OberonAdapter> {
  vi.stubEnv("USE_DEVELOPMENT_SEND", "true")
  vi.stubEnv("USE_DEVELOPMENT_DATABASE", "true")
  vi.stubEnv("SQLITE_FILE", sqliteUrl)

  await rm(sqliteDirectory, { recursive: true, force: true })
  await closeDevelopmentClient()

  vi.resetModules()

  const { plugin } = await import("./index")

  const developmentPlugin = plugin({
    getAdapter: () => fromPartial({}),
    phase: "bootstrap",
  })

  await developmentPlugin.bootstrap?.()

  onCleanup(async () => {
    delete process.env.SQLITE_FILE
    delete process.env.USE_DEVELOPMENT_DATABASE
    delete process.env.USE_DEVELOPMENT_SEND
    await closeDevelopmentClient()
    await rm(sqliteDirectory, { recursive: true, force: true })
  })

  const { getClient } = await import("./db/client")
  return initAdapter({
    client: { version: 1, components: {} },
    plugins: [() => ({ name: "development", adapter: getDatabaseAdapter(getClient) })],
  })
}

createAdapterTests({
  description: "development plugin",
  test,
  getAdapter: getDevelopmentAdapter,
})

test.describe("runtime SQLite client", { tags: ["ai"] }, () => {
  test("sets busy_timeout on fresh runtime connections without calling initialise", async () => {
    const clientDirectory = resolve(rootDirectory, ".tmp/development-plugin-client-tests")
    const clientFile = resolve(clientDirectory, "oberon.db")

    vi.stubEnv("SQLITE_FILE", `file:${clientFile}`)
    await rm(clientDirectory, { recursive: true, force: true })
    await mkdir(clientDirectory, { recursive: true })
    await closeDevelopmentClient()
    vi.resetModules()

    try {
      const { getClient } = await import("./db/client")
      const result = await getClient().run(sql`PRAGMA busy_timeout;`)

      expect(result.rows[0]?.[0]).toBe(5000)
    } finally {
      vi.unstubAllEnvs()
      await closeDevelopmentClient()
      await rm(clientDirectory, { recursive: true, force: true })
    }
  })
})
