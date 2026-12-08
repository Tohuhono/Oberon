import { mkdir, rm } from "fs/promises"
import { resolve } from "path"

import { expect, test, fromPartial, vi } from "@dev/vitest"
import { createTimeOrderedId, INITIAL_DATA, type OberonAdapter } from "@oberoncms/core"
import { initAdapter } from "@oberoncms/core/adapter"
import { getDatabaseAdapter } from "@oberoncms/sqlite/adapter"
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
      "migrates publishedData and latestRevisionId independently without publishing unpublished edits",
      async ({ adapter: storage }) => {
        const updatedAt = new Date()
        const user = { id: "editor", email: "editor@example.com", role: "admin" as const }
        const pageKey = "migration-page-key"
        const sharedKey = "/_shared/migration-shared"

        const { getClient } = await import("./db/client")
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
          plugins: [() => ({ name: "component-storage", adapter: getDatabaseAdapter(getClient) })],
        })

        await storage.updateSite({
          updatedAt,
          updatedBy: user.email,
          version: 1,
          components: { Text: 0 },
        })
        await storage.createComponent({
          key: pageKey,
          type: "page",
          path: "/migration-page",
          revisionId: createTimeOrderedId(),
          publish: true,
          createdAt: updatedAt,
          createdBy: user.email,
          data: {
            ...INITIAL_DATA,
            content: [{ type: "Text", props: { id: "page-text", text: "published" } }],
          },
        })
        await storage.saveRevision({
          componentKey: pageKey,
          revisionId: createTimeOrderedId(),
          createdAt: new Date(updatedAt.getTime() + 1000),
          createdBy: user.email,
          data: {
            ...INITIAL_DATA,
            content: [{ type: "Text", props: { id: "page-text", text: "draft" } }],
          },
        })
        await storage.createComponent({
          key: sharedKey,
          type: "shared",
          revisionId: createTimeOrderedId(),
          publish: false,
          createdAt: updatedAt,
          createdBy: user.email,
          data: {
            root: { props: { title: "Shared", exposures: [] } },
            content: [{ type: "Text", props: { id: "shared-text", text: "unpublished shared" } }],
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
          success: expect.arrayContaining([pageKey, sharedKey]),
        })

        const migratedPage = await adapter.getComponent({ key: pageKey })
        expect(migratedPage?.publishedData).toMatchObject({
          content: [{ props: { text: "published migrated" } }],
        })
        expect(migratedPage?.latestRevisionId).not.toBe(migratedPage?.publishedRevisionId)
        const latestPageRev = await adapter.getRevision({
          componentKey: pageKey,
          revisionId: migratedPage!.latestRevisionId,
        })
        expect(latestPageRev?.data).toMatchObject({
          content: [{ props: { text: "draft migrated" } }],
        })

        const migratedShared = await adapter.getComponent({ key: sharedKey })
        expect(migratedShared?.publishedRevisionId).toBeNull()
        expect(migratedShared?.publishedData).toBeNull()
        const latestSharedRev = await adapter.getRevision({
          componentKey: sharedKey,
          revisionId: migratedShared!.latestRevisionId,
        })
        expect(latestSharedRev?.data).toMatchObject({
          content: [{ props: { text: "unpublished shared migrated" } }],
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
