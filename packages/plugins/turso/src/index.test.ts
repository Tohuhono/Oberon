import { mkdir, rm } from "fs/promises"
import { dirname, resolve } from "path"

import { describe, expect, fromPartial, it, vi } from "@dev/vitest"
import { createClient, type Client } from "@libsql/client"
import { initAdapter } from "@oberoncms/core/adapter"
import { getDatabaseAdapter } from "@oberoncms/sqlite/adapter"
import { drizzle } from "drizzle-orm/libsql"

const rootDirectory = resolve(import.meta.dirname, "../../../..")
const sqliteFile = resolve(rootDirectory, ".tmp/turso-plugin-unit-tests.db")

describe("turso plugin", { tags: ["baseline"] }, () => {
  it("applies Turso migrations during bootstrap and supports persistence", async () => {
    await mkdir(dirname(sqliteFile), { recursive: true })
    await rm(sqliteFile, { force: true })

    vi.stubEnv("USE_DEVELOPMENT_DATABASE", "false")
    vi.resetModules()

    const client: Client = createClient({ url: `file:${sqliteFile}` })
    const db = drizzle({ client })

    vi.doMock("./db/client", () => ({
      getClient: () => db,
    }))

    try {
      const { plugin } = await import("./index")
      const tursoPlugin = plugin({ getAdapter: () => fromPartial({}), phase: "bootstrap" })

      await tursoPlugin.bootstrap?.()

      const adapter = initAdapter({
        client: { version: 1, components: {} },
        plugins: [() => ({ name: "turso", adapter: getDatabaseAdapter(() => db) })],
      })

      await adapter.putKV({ namespace: "turso", key: "smoke", value: { ok: true } })
      await expect(adapter.getKV({ namespace: "turso", key: "smoke" })).resolves.toEqual({
        ok: true,
      })
    } finally {
      vi.unstubAllEnvs()
      vi.doUnmock("./db/client")
      await client.close()
      await rm(sqliteFile, { force: true })
    }
  })
})
