import { resolve } from "path"

import { fromPartial, test } from "@dev/vitest"
import type { OberonAdapter, OberonPluginAdapter, PageData } from "@oberoncms/core"
import { createRevisionId, NotImplementedError, ResponseError } from "@oberoncms/core"
import { createPluginTest, createStorageAdapterFactory } from "@oberoncms/testing"
import { z } from "zod"

import { name as pluginName } from "../package.json" with { type: "json" }
import { plugin as tailwindPlugin } from "./index"

const rootDirectory = resolve(import.meta.dirname, "../../../..")

const sqliteFile = resolve(rootDirectory, ".tmp/tailwind-plugin-unit-tests.db")

function pageData(className: string): PageData {
  return {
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
  .extend("create", async ({ adapter, plugin }) =>
    plugin.adapter!.createComponent!({
      getAdapter: () => asFinalAdapter(adapter),
      next: adapter.createComponent,
    }),
  )
  .extend("publish", async ({ adapter, plugin }) =>
    plugin.adapter!.publishComponent!({
      getAdapter: () => asFinalAdapter(adapter),
      next: adapter.publishComponent,
    }),
  )
  .extend("publishRelease", async ({ adapter, plugin }) =>
    plugin.adapter!.publishRelease!({
      getAdapter: () => asFinalAdapter(adapter),
      next: adapter.publishRelease,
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
    "keeps previous stylesheet URLs available, ignores unpublished Components, and clears unused classes on bootstrap",
    async ({ expect, adapter, plugin, create, publish }) => {
      const now = new Date("2025-01-01T00:00:00.000Z")
      const rev1 = createRevisionId()
      await create({
        key: "page-home",
        type: "page",
        path: "/",
        revisionId: rev1,
        data: pageData("underline"),
        publish: false,
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      // Unpublished component must not mutate Tailwind state
      await expect(getStylesheetPath(adapter)).resolves.toBeNull()

      await publish({
        key: "page-home",
        revisionId: rev1,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
      const firstPath = await getStylesheetPath(adapter)
      expect(firstPath).not.toBeNull()

      const rev2 = createRevisionId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: rev2,
        data: pageData("text-red-500 md:grid p-1"),
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await publish({
        key: "page-home",
        revisionId: rev2,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
      const secondPath = await getStylesheetPath(adapter)
      expect(secondPath).not.toBe(firstPath)

      const rev3 = createRevisionId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: rev3,
        data: pageData(""),
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await publish({
        key: "page-home",
        revisionId: rev3,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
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
    "merges classes incrementally on publishComponent and publishRelease without scanning stored Components",
    async ({ expect, adapter, plugin }) => {
      const now = new Date("2025-01-01T00:00:00.000Z")
      await adapter.createComponent({
        key: "page-home",
        type: "page",
        path: "/",
        revisionId: createRevisionId(),
        data: pageData("underline"),
        publish: true,
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await plugin.bootstrap?.()
      const baselinePath = await getStylesheetPath(adapter)

      const noScanAdapter = fromPartial<OberonAdapter>({
        ...adapter,
        listComponents: async () => {
          throw new Error("listComponents should not run during runtime writes")
        },
        getPublishedComponent: async () => {
          throw new Error("getPublishedComponent should not run during runtime writes")
        },
      })

      const publish = plugin.adapter!.publishComponent!({
        getAdapter: () => noScanAdapter,
        next: adapter.publishComponent,
      })
      const publishRelease = plugin.adapter!.publishRelease!({
        getAdapter: () => noScanAdapter,
        next: adapter.publishRelease,
      })

      const revSame = createRevisionId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: revSame,
        data: pageData("underline"),
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await publish({
        key: "page-home",
        revisionId: revSame,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
      await expect(getStylesheetPath(adapter)).resolves.toBe(baselinePath)

      const nestedRev = createRevisionId()
      await adapter.createComponent({
        key: "page-nested",
        type: "page",
        path: "/nested",
        revisionId: nestedRev,
        publish: false,
        createdAt: now,
        createdBy: "test@oberon.invalid",
        data: {
          content: [
            {
              type: "Container",
              props: {
                className: "font-bold",
                slot: [{ type: "Text", props: { className: "text-lg" } }],
              },
            },
          ],
          root: { props: { title: "Nested" } },
        },
      })

      const releaseId = createRevisionId()
      await adapter.createRelease({
        id: releaseId,
        title: "Style release",
        status: "open",
        previewSecret: null,
        entries: {
          "page-nested": { publication: { action: "publish", revisionId: nestedRev } },
        },
        createdAt: now,
        createdBy: "test@oberon.invalid",
        updatedAt: now,
        updatedBy: "test@oberon.invalid",
        publishedAt: null,
        publishedBy: null,
      })

      await publishRelease({
        id: releaseId,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })

      const addedPath = await getStylesheetPath(adapter)
      expect(addedPath).not.toBe(baselinePath)
      const addedCss = await (await requestStylesheet(plugin, adapter, addedPath)).text()
      expect(addedCss).toContain(".underline")
      expect(addedCss).toContain(".font-bold")
      expect(addedCss).toContain(".text-lg")
    },
  )

  tailwindTest(
    "includes classes from published Shared components and Exposed className props",
    async ({ expect, adapter, plugin, create, publish }) => {
      const key = "className__11111111_2222_3333_4444_555555555555"
      const body = "content__66666666_7777_8888_9999_aaaaaaaaaaaa"
      const updatedAt = new Date()
      const sharedData: PageData = {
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
      }
      await create({
        key: "/_shared/banner",
        type: "shared",
        revisionId: createRevisionId(),
        publish: true,
        createdAt: updatedAt,
        createdBy: "test",
        data: sharedData,
      })
      await create({
        key: "page-home",
        type: "page",
        path: "/",
        revisionId: createRevisionId(),
        publish: true,
        createdAt: updatedAt,
        createdBy: "test",
        data: {
          root: {},
          content: [
            {
              type: "/_shared/banner",
              props: {
                id: "instance",
                [key]: "underline",
                [body]: [{ type: "Text", props: { id: "owned-text", className: "font-bold" } }],
              },
            },
          ],
        },
      })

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

      const nextRev = createRevisionId()
      await adapter.saveRevision({
        componentKey: "/_shared/banner",
        revisionId: nextRev,
        createdAt: updatedAt,
        createdBy: "test",
        data: {
          ...sharedData,
          content: [
            { type: "Text", props: { id: "banner-text", className: "block uppercase" } },
            { type: "Container", props: { id: "banner-body", content: [] } },
          ],
        },
      })
      await publish({
        key: "/_shared/banner",
        revisionId: nextRev,
        publishedAt: updatedAt,
        publishedBy: "test",
      })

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
    "fails loudly during bootstrap when KV storage is unavailable",
    async ({ expect }) => {
      const now = new Date()
      const adapter = fromPartial<OberonAdapter>({
        listComponents: async () => [
          {
            key: "page-home",
            type: "page",
            latestRevisionId: "rev-1",
            publishedRevisionId: "rev-1",
            updatedAt: now,
            updatedBy: "test",
            publishedAt: now,
            publishedBy: "test",
          },
        ],
        getPublishedComponent: async () => ({
          key: "page-home",
          type: "page",
          publishedRevisionId: "rev-1",
          publishedData: pageData("underline"),
          publishedAt: now,
          publishedBy: "test",
        }),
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
    },
  )

  tailwindTest(
    "keeps the previous stylesheet available and retryable when a refresh fails",
    async ({ expect, adapter, plugin, publish }) => {
      const now = new Date("2025-01-01T00:00:00.000Z")
      await adapter.createComponent({
        key: "page-home",
        type: "page",
        path: "/",
        revisionId: createRevisionId(),
        data: pageData("underline"),
        publish: true,
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await plugin.bootstrap?.()
      const href = await getStylesheetPath(adapter)

      const rev2 = createRevisionId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: rev2,
        data: pageData("text-red-500"),
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })

      const failingAdapter = fromPartial<OberonAdapter>({
        ...adapter,
        putKV: async () => {
          throw new Error("boom")
        },
      })

      await expect(
        plugin.adapter?.publishComponent?.({
          getAdapter: () => failingAdapter,
          next: adapter.publishComponent,
        })({
          key: "page-home",
          revisionId: rev2,
          publishedAt: now,
          publishedBy: "test@oberon.invalid",
        }),
      ).rejects.toThrow(new ResponseError("Failed to update Tailwind styles: boom"))

      await expect(getStylesheetPath(adapter)).resolves.toBe(href)

      await publish({
        key: "page-home",
        revisionId: rev2,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
      const retriedPath = await getStylesheetPath(adapter)
      expect(retriedPath).not.toBe(href)
      const retriedCss = await (await requestStylesheet(plugin, adapter, retriedPath)).text()
      expect(retriedCss).toContain(".underline")
      expect(retriedCss).toContain(".text-red-500")
    },
  )
})
