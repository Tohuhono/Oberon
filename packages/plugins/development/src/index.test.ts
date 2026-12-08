import { mkdir, rm } from "fs/promises"
import { resolve } from "path"

import { expect, test, fromPartial, vi } from "@dev/vitest"
import { INITIAL_DATA, type OberonPluginAdapter } from "@oberoncms/core"
import { getAdapter } from "@oberoncms/sqlite/adapter"
import { createAdapterTest, createAdapterTests } from "@oberoncms/testing"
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
): Promise<OberonPluginAdapter> {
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

  return fromPartial(getAdapter((await import("./db/client")).getClient))
}

createAdapterTests({
  description: "development plugin",
  test,
  getAdapter: getDevelopmentAdapter,
})

const developmentAdapterTest = createAdapterTest(test).extend(
  "adapter",
  { scope: "worker" },
  // oxlint-disable-next-line no-empty-pattern
  async ({}, { onCleanup }) => getDevelopmentAdapter(onCleanup),
)

developmentAdapterTest.describe(
  "Component migrations",
  { tags: ["ai", "feature-shared-components"] },
  () => {
    developmentAdapterTest(
      "migrates Puck data in both Pages and Shared components",
      async ({ adapter: storage }) => {
        const { initAdapter } = await import("@oberoncms/core/adapter")
        const updatedAt = new Date()
        const user = { id: "editor", email: "editor@example.com", role: "admin" as const }
        const page = "/migration-page"
        const shared = "/_shared/migration-shared"
        const publication = { updatedAt, updatedBy: user.email }

        const adapter = initAdapter({
          client: fromPartial({
            version: 1,
            components: {
              Text: {
                transforms: [
                  (props: Record<string, unknown>) => {
                    return { ...props, text: String(props.text) + " migrated" }
                  },
                ],
              },
            },
          }),
          plugins: [
            () => ({
              name: "component-storage",
              adapter: {
                listComponents: () => storage.listComponents,
                getComponent: () => storage.getComponent,
                getSite: () => storage.getSite,
                updateComponent: () => storage.updateComponent,
                updateSite: () => storage.updateSite,
              },
            }),
          ],
        })

        await storage.updateSite({ ...publication, version: 1, components: { Text: 0 } })
        await storage.addComponent({
          ...publication,
          key: page,
          type: "page",
          data: {
            ...INITIAL_DATA,
            content: [{ type: "Text", props: { id: "page-text", text: "page" } }],
          },
        })
        await storage.addComponent({
          ...publication,
          key: shared,
          type: "shared",
          data: {
            root: { props: { title: "Shared", exposures: [] } },
            content: [{ type: "Text", props: { id: "shared-text", text: "shared" } }],
          },
        })

        const migrate = async () => {
          let chunk = await adapter.migrateData(user)
          while (chunk.next && chunk.iteratorResult.value?.type !== "summary")
            chunk = await chunk.next
          return chunk.iteratorResult.value
        }

        await expect(migrate()).resolves.toMatchObject({
          error: [],
          success: expect.arrayContaining([page, shared]),
        })
        await expect(adapter.getComponent({ key: page })).resolves.toMatchObject({
          data: { content: [{ props: { text: "page migrated" } }] },
        })
        await expect(adapter.getComponent({ key: shared })).resolves.toMatchObject({
          data: { content: [{ props: { text: "shared migrated" } }] },
        })
      },
    )
  },
)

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
