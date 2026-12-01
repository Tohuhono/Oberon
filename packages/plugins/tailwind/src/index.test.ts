import { resolve } from "path"

import { fromPartial, test } from "@dev/vitest"
import type { OberonAdapter, OberonPluginAdapter } from "@oberoncms/core"
import { NotImplementedError, ResponseError, type OberonComponentRecord } from "@oberoncms/core"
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
  .extend("add", async ({ adapter, plugin }) =>
    plugin.adapter!.addComponent!({
      getAdapter: () => asFinalAdapter(adapter),
      next: adapter.addComponent,
    }),
  )

tailwindTest.describe("tailwind plugin", { tags: ["ai", "issue-314", "issue-407"] }, () => {
  tailwindTest.beforeEach(async ({ adapter }) => {
    const hash = await getActiveHash(adapter)
    if (hash) await adapter.deleteKV({ namespace: pluginName, key: `asset:${hash}` })
    await adapter.deleteKV({ namespace: pluginName, key: "state" })
    for (const { key } of await adapter.listComponents()) {
      await adapter.deleteComponent({ key })
    }
  })

  tailwindTest(
    "keeps previous stylesheet URLs available and clears unused classes on bootstrap",
    async ({ expect, adapter, plugin, publish }) => {
      await publish(createPage("underline"))
      const firstPath = await getStylesheetPath(adapter)

      await publish(createPage("text-red-500 md:grid p-1"))
      const secondPath = await getStylesheetPath(adapter)
      expect(secondPath).not.toBe(firstPath)

      await publish(createPage(""))
      await expect(getStylesheetPath(adapter)).resolves.toBe(secondPath)

      await plugin.bootstrap?.()
      await expect(getStylesheetPath(adapter)).resolves.toBeNull()

      const first = await requestStylesheet(plugin, adapter, firstPath)
      expect(first.status).toBe(200)
      await expect(first.text()).resolves.toContain(".underline")

      const second = await requestStylesheet(plugin, adapter, secondPath)
      expect(second.status).toBe(200)
      const css = await second.text()
      expect(css).toContain(".underline")
      expect(css).toContain(".text-red-500")
      expect(css).toContain(".md\\:grid")
      expect(css).toContain(".p-1")
    },
  )

  tailwindTest(
    "merges classes incrementally on addComponent and updateComponent without reading stored Components",
    async ({ expect, adapter, plugin }) => {
      await adapter.updateComponent(createPage("underline", "/"))
      await plugin.bootstrap?.()
      const baselinePath = await getStylesheetPath(adapter)

      const noScanAdapter = fromPartial<OberonAdapter>({
        ...adapter,
        listComponents: async () => {
          throw new Error("listComponents should not run during runtime writes")
        },
        getComponent: async () => {
          throw new Error("getComponent should not run during runtime writes")
        },
      })

      const add = plugin.adapter!.addComponent!({
        getAdapter: () => noScanAdapter,
        next: adapter.addComponent,
      })
      const update = plugin.adapter!.updateComponent!({
        getAdapter: () => noScanAdapter,
        next: adapter.updateComponent,
      })

      await update(createPage("underline", "/"))
      await expect(getStylesheetPath(adapter)).resolves.toBe(baselinePath)

      await add({
        key: "/nested",
        type: "page",
        updatedAt: new Date("2025-01-01T00:00:00.000Z"),
        updatedBy: "test@oberon.invalid",
        data: {
          content: [
            {
              type: "Container",
              props: {
                className: "font-bold",
                slot: [
                  {
                    type: "Text",
                    props: {
                      className: "text-lg",
                    },
                  },
                ],
              },
            },
          ],
          root: { props: { title: "Nested" } },
        },
      })

      const addedPath = await getStylesheetPath(adapter)
      expect(addedPath).not.toBe(baselinePath)
      const addedCss = await (await requestStylesheet(plugin, adapter, addedPath)).text()
      expect(addedCss).toContain(".underline")
      expect(addedCss).toContain(".font-bold")
      expect(addedCss).toContain(".text-lg")

      await update(createPage("italic", "/"))
      const updatedPath = await getStylesheetPath(adapter)
      expect(updatedPath).not.toBe(addedPath)
      const updatedCss = await (await requestStylesheet(plugin, adapter, updatedPath)).text()
      expect(updatedCss).toContain(".underline")
      expect(updatedCss).toContain(".font-bold")
      expect(updatedCss).toContain(".text-lg")
      expect(updatedCss).toContain(".italic")
    },
  )

  tailwindTest(
    "skips reading the stylesheet asset or writing KV when a runtime write adds no classes",
    async ({ expect, adapter, plugin, publish }) => {
      await publish(createPage("underline"))
      const path = await getStylesheetPath(adapter)
      const readKeys: string[] = []
      const writeKeys: string[] = []

      const getKV: OberonAdapter["getKV"] = async (query) => {
        readKeys.push(query.key)
        return adapter.getKV(query)
      }
      const putKV: OberonAdapter["putKV"] = async (entry) => {
        writeKeys.push(entry.key)
        return adapter.putKV(entry)
      }
      const trackingAdapter = fromPartial<OberonAdapter>({
        ...adapter,
        getKV,
        putKV,
      })

      await plugin.adapter!.updateComponent!({
        getAdapter: () => trackingAdapter,
        next: adapter.updateComponent,
      })(createPage("underline"))

      expect(readKeys).toEqual(["state"])
      expect(writeKeys).toEqual([])
      await expect(getStylesheetPath(adapter)).resolves.toBe(path)
    },
  )

  tailwindTest(
    "retains classes after deletion until bootstrap reconciles",
    async ({ expect, adapter, plugin, add, publish }) => {
      expect(plugin.adapter?.deleteComponent).toBeUndefined()

      await publish(createPage("underline", "/"))
      await add(createPage("italic", "/other"))
      const beforeDeletePath = await getStylesheetPath(adapter)

      await adapter.deleteComponent({ key: "/other" })
      await expect(getStylesheetPath(adapter)).resolves.toBe(beforeDeletePath)

      await plugin.bootstrap?.()
      const reconciledPath = await getStylesheetPath(adapter)
      expect(reconciledPath).not.toBe(beforeDeletePath)
      const css = await (await requestStylesheet(plugin, adapter, reconciledPath)).text()
      expect(css).toContain(".underline")
      expect(css).not.toContain(".italic")
    },
  )

  tailwindTest(
    "includes classes from published Shared components, Exposed className props, and keeps Consumer classes when the Shared component changes",
    async ({ expect, adapter, plugin, add, publish }) => {
      const key = "className__11111111_2222_3333_4444_555555555555"
      const body = "content__66666666_7777_8888_9999_aaaaaaaaaaaa"
      const updatedAt = new Date()
      const source = {
        key: "/_shared/banner",
        type: "shared" as const,
        updatedAt,
        updatedBy: "test",
        data: {
          root: {
            props: {
              title: "Banner",
              exposures: [
                { key, label: "Style", nodeId: "banner-text", prop: "className" },
                { key: body, label: "Body", nodeId: "banner-body", prop: "content" },
              ],
            },
          },
          content: [
            { type: "Text", props: { id: "banner-text", className: "block italic" } },
            { type: "Container", props: { id: "banner-body", content: [] } },
          ],
        },
      }
      const page = {
        key: "/",
        type: "page" as const,
        updatedAt,
        updatedBy: "test",
        data: {
          root: {},
          content: [
            {
              type: "SharedComponent",
              props: {
                id: "instance",
                sharedComponentKey: "/_shared/banner",
                [key]: "underline",
                [body]: [{ type: "Text", props: { id: "owned-text", className: "font-bold" } }],
              },
            },
          ],
        },
      }
      await add(source)
      await add(page)

      const initialResponse = await requestStylesheet(
        plugin,
        adapter,
        await getStylesheetPath(adapter),
      )
      expect(initialResponse.status).toBe(200)
      const initialCss = await initialResponse.text()
      for (const utility of [".block", ".font-bold", ".italic", ".underline"]) {
        expect(initialCss).toContain(utility)
      }
      await expect(
        adapter.getKV({ namespace: pluginName, key: "state" }),
      ).resolves.not.toHaveProperty("exposedClassKeys")

      await publish({
        ...source,
        data: {
          ...source.data,
          content: [
            { type: "Text", props: { id: "banner-text", className: "block uppercase" } },
            { type: "Container", props: { id: "banner-body", content: [] } },
          ],
        },
      })

      const updatedResponse = await requestStylesheet(
        plugin,
        adapter,
        await getStylesheetPath(adapter),
      )
      expect(updatedResponse.status).toBe(200)
      const updatedCss = await updatedResponse.text()
      for (const utility of [".block", ".font-bold", ".italic", ".underline", ".uppercase"]) {
        expect(updatedCss).toContain(utility)
      }

      await plugin.bootstrap?.()
      const reconciledResponse = await requestStylesheet(
        plugin,
        adapter,
        await getStylesheetPath(adapter),
      )
      expect(reconciledResponse.status).toBe(200)
      const reconciledCss = await reconciledResponse.text()
      for (const utility of [".block", ".font-bold", ".underline", ".uppercase"]) {
        expect(reconciledCss).toContain(utility)
      }
      expect(reconciledCss).not.toContain(".italic")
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

  tailwindTest(
    "surfaces ResponseError when KV storage is unavailable during runtime write",
    async ({ expect }) => {
      let persisted = false
      const adapter = fromPartial<OberonAdapter>({
        updateComponent: async () => {
          persisted = true
        },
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
      ).rejects.toThrow(new NotImplementedError("This action is not available in the demo"))

      expect(persisted).toBe(true)

      const response = await plugin.handlers
        ?.tailwind?.(adapter)
        .GET?.(new Request("https://oberon.invalid/cms/api/tailwind"))

      expect(response?.status).toBe(404)
    },
  )

  tailwindTest(
    "keeps the previous stylesheet available and retryable when a refresh fails",
    async ({ expect, adapter, plugin, publish }) => {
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
      ).rejects.toThrow(new ResponseError("Failed to update Tailwind styles: boom"))

      await expect(getStylesheetPath(adapter)).resolves.toBe(href)
      const response = await requestStylesheet(plugin, adapter, href)
      expect(response.status).toBe(200)
      await expect(response.text()).resolves.toContain(".underline")
      await expect(adapter.getComponent({ key: page.key })).resolves.toMatchObject({
        data: page.data,
      })

      await publish(page)
      const retriedPath = await getStylesheetPath(adapter)
      expect(retriedPath).not.toBe(href)
      const retriedCss = await (await requestStylesheet(plugin, adapter, retriedPath)).text()
      expect(retriedCss).toContain(".underline")
      expect(retriedCss).toContain(".text-red-500")
    },
  )
})
