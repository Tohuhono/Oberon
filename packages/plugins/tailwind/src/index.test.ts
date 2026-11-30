import { resolve } from "path"

import { fromPartial, test } from "@dev/vitest"
import type { OberonAdapter, OberonPluginAdapter } from "@oberoncms/core"
import { NotImplementedError, type OberonComponentRecord } from "@oberoncms/core"
import { createPluginTest, createStorageAdapterFactory } from "@oberoncms/testing"
import { z } from "zod"

import { name as pluginName } from "../package.json" with { type: "json" }
import { plugin as tailwindPlugin } from "./index"

const rootDirectory = resolve(import.meta.dirname, "../../../..")

const sqliteFile = resolve(rootDirectory, ".tmp/tailwind-plugin-unit-tests.db")

function createPage(className: string, key = "/"): OberonComponentRecord {
  return {
    key,
    type: "page",
    updatedAt: new Date("2025-01-01T00:00:00.000Z"),
    updatedBy: "test@oberon.invalid",
    data: {
      content: [
        {
          type: "Text",
          props: {
            className,
          },
        },
      ],
      root: {
        props: {
          title: "Test",
        },
      },
    },
  }
}

const tailwindStateSchema = z.object({
  activeHash: z.string().nullable(),
})

async function getActiveHash(adapter: Pick<OberonPluginAdapter, "getKV">) {
  const state = tailwindStateSchema.safeParse(
    await adapter.getKV({ namespace: pluginName, key: "state" }),
  )
  return state.success ? state.data.activeHash : null
}

async function getStylesheetPath(adapter: Pick<OberonPluginAdapter, "getKV">) {
  const hash = await getActiveHash(adapter)
  return hash ? `/cms/api/tailwind/${hash}.css` : null
}

async function requestStylesheet(
  plugin: ReturnType<typeof tailwindPlugin>,
  adapter: OberonPluginAdapter,
  path: string | null,
) {
  if (!path) throw new Error("Expected a published stylesheet")
  return plugin.handlers!.tailwind!(asFinalAdapter(adapter)).GET!(
    new Request(`https://oberon.invalid${path}`),
  )
}

const createAdapter = createStorageAdapterFactory({
  sqliteFile,
})

const asFinalAdapter = (adapter: OberonPluginAdapter) => fromPartial<OberonAdapter>(adapter)

const tailwindTest = createPluginTest(test)
  .extend(
    "adapter",
    { scope: "worker" },
    // oxlint-disable-next-line no-empty-pattern
    async ({}, { onCleanup }) => {
      return createAdapter(onCleanup)
    },
  )
  .extend("plugin", { scope: "worker" }, async ({ adapter }) => {
    return tailwindPlugin({ getAdapter: () => asFinalAdapter(adapter), phase: "runtime" })
  })
  .extend("publish", async ({ adapter, plugin }) =>
    plugin.adapter!.updateComponent!({
      getAdapter: () => asFinalAdapter(adapter),
      next: adapter.updateComponent,
    }),
  )

tailwindTest.describe("tailwind plugin", { tags: ["ai", "issue-314"] }, () => {
  tailwindTest.beforeEach(async ({ adapter }) => {
    const hash = await getActiveHash(adapter)
    if (hash) await adapter.deleteKV({ namespace: pluginName, key: `asset:${hash}` })
    await adapter.deleteKV({ namespace: pluginName, key: "state" })
    for (const { key } of await adapter.listComponents()) {
      await adapter.deleteComponent({ key })
    }
  })

  tailwindTest(
    "keeps previous stylesheet URLs available after styles change or are cleared",
    async ({ expect, adapter, plugin, publish }) => {
      await publish(createPage("underline"))
      const firstPath = await getStylesheetPath(adapter)

      await publish(createPage("text-red-500 md:grid p-1"))
      const secondPath = await getStylesheetPath(adapter)
      expect(secondPath).not.toBe(firstPath)

      await publish(createPage(""))
      await expect(getStylesheetPath(adapter)).resolves.toBeNull()

      const first = await requestStylesheet(plugin, adapter, firstPath)
      expect(first.status).toBe(200)
      await expect(first.text()).resolves.toContain(".underline")

      const second = await requestStylesheet(plugin, adapter, secondPath)
      expect(second.status).toBe(200)
      const css = await second.text()
      expect(css).toContain(".text-red-500")
      expect(css).toContain(".md\\:grid")
      expect(css).toContain(".p-1")
    },
  )

  tailwindTest(
    "reconciles missing assets during bootstrap",
    async ({ expect, adapter, plugin, publish }) => {
      await publish(createPage("underline"))
      const hash = await getActiveHash(adapter)
      const path = await getStylesheetPath(adapter)
      await adapter.deleteKV({ namespace: pluginName, key: `asset:${hash}` })

      const missing = await requestStylesheet(plugin, adapter, path)
      expect(missing.status).toBe(404)

      await plugin.bootstrap?.()

      const restored = await requestStylesheet(plugin, adapter, path)
      expect(restored.status).toBe(200)
      await expect(restored.text()).resolves.toContain(".underline")
    },
  )

  tailwindTest(
    "fails loudly during bootstrap when KV storage is unavailable",
    async ({ expect }) => {
      const adapter = fromPartial<OberonAdapter>({
        listComponents: async () => [
          { key: "/", type: "page", updatedAt: new Date(), updatedBy: "test" },
        ],
        getComponent: async () => createPage("underline"),
        getKV: async () => {
          throw new NotImplementedError("This action is not available in the demo")
        },
        putKV: async () => {
          throw new NotImplementedError("This action is not available in the demo")
        },
      })
      const plugin = tailwindPlugin({ getAdapter: () => adapter, phase: "bootstrap" })

      await expect(plugin.bootstrap?.()).rejects.toThrow(
        new NotImplementedError("This action is not available in the demo"),
      )

      const response = await plugin.handlers
        ?.tailwind?.(adapter)
        .GET?.(new Request("https://oberon.invalid/cms/api/tailwind"))

      expect(response?.status).toBe(404)
    },
  )

  tailwindTest("lets publication succeed when KV storage is unavailable", async ({ expect }) => {
    const adapter = fromPartial<OberonAdapter>({
      updateComponent: async () => {},
      listComponents: async () => [
        { key: "/", type: "page", updatedAt: new Date(), updatedBy: "test" },
      ],
      getComponent: async () => createPage("underline"),
      getKV: async () => {
        throw new NotImplementedError("This action is not available in the demo")
      },
      putKV: async () => {
        throw new NotImplementedError("This action is not available in the demo")
      },
    })
    const plugin = tailwindPlugin({ getAdapter: () => adapter, phase: "runtime" })
    await expect(
      plugin.adapter?.updateComponent?.({
        getAdapter: () => asFinalAdapter(adapter),
        next: adapter.updateComponent,
      })(createPage("underline")),
    ).resolves.toBeUndefined()

    const response = await plugin.handlers
      ?.tailwind?.(adapter)
      .GET?.(new Request("https://oberon.invalid/cms/api/tailwind"))

    expect(response?.status).toBe(404)
  })

  tailwindTest(
    "keeps the previous stylesheet when a refresh fails",
    async ({ expect, adapter, plugin }) => {
      await adapter.updateComponent(createPage("underline"))
      await plugin.bootstrap?.()
      const href = await getStylesheetPath(adapter)

      const page = createPage("text-red-500")
      const failingAdapter = fromPartial<OberonAdapter>({
        ...adapter,
        putKV: async () => {
          throw new Error("boom")
        },
      })
      await expect(
        plugin.adapter?.updateComponent?.({
          getAdapter: () => failingAdapter,
          next: adapter.updateComponent,
        })(page),
      ).resolves.toBeUndefined()

      await expect(getStylesheetPath(adapter)).resolves.toBe(href)
      const response = await requestStylesheet(plugin, adapter, href)
      expect(response.status).toBe(200)
      await expect(response.text()).resolves.toContain(".underline")
      await expect(adapter.getComponent({ key: page.key })).resolves.toMatchObject({
        data: page.data,
      })
    },
  )
})
