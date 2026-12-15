import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

import { fromPartial, test } from "@dev/vitest"
import type { OberonAdapter, OberonPluginAdapter, PageData } from "@oberoncms/core"
import { createTimeOrderedId, NotImplementedError, ResponseError } from "@oberoncms/core"
import { createAdapterTest, createStorageAdapterFactory } from "@oberoncms/testing"
import { z } from "zod"

import { name as pluginName } from "../package.json" with { type: "json" }
import { createTailwindPlugin } from "./index"
import oberonTailwindLoader from "./loader"
import { withTailwind } from "./next"
import { generateTailwindEntryModule, loadTailwindEntryFromDisk } from "./resolve"
import { oberonTailwind } from "./vite"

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
  plugin: ReturnType<ReturnType<typeof createTailwindPlugin>>,
  adapter: OberonAdapter,
  path: string | null,
) {
  if (!path) throw new Error("Expected a published stylesheet")
  return plugin.handlers!.tailwind!(adapter).GET!(new Request(`https://oberon.invalid${path}`))
}

const createAdapter = createStorageAdapterFactory({
  sqliteFile,
})

const tailwindTest = createAdapterTest(test)
  .extend(
    "adapter",
    { scope: "worker" },
    // oxlint-disable-next-line no-empty-pattern
    async ({}, { onCleanup }) => {
      return createAdapter(onCleanup)
    },
  )
  .extend(
    "baseCssPath",
    { scope: "worker" },
    // oxlint-disable-next-line no-empty-pattern
    async ({}, { onCleanup }) => {
      const tmpRoot = resolve(rootDirectory, ".tmp")
      await mkdir(tmpRoot, { recursive: true })
      const dir = await mkdtemp(join(tmpRoot, "tailwind-base-"))
      const cssPath = join(dir, "app.css")
      await writeFile(cssPath, '@import "tailwindcss";\n')
      onCleanup(() => rm(dir, { recursive: true, force: true }))
      return cssPath
    },
  )
  .extend("plugin", async ({ adapter, baseCssPath }) => {
    return createTailwindPlugin({ css: baseCssPath })({
      getAdapter: () => adapter,
      phase: "runtime",
    })
  })
  .extend("create", async ({ adapter, plugin }) =>
    plugin.adapter!.createComponent!({
      getAdapter: () => adapter,
      next: adapter.createComponent,
    }),
  )
  .extend("publish", async ({ adapter, plugin }) =>
    plugin.adapter!.publishComponent!({
      getAdapter: () => adapter,
      next: adapter.publishComponent,
    }),
  )
  .extend("publishRelease", async ({ adapter, plugin }) =>
    plugin.adapter!.publishRelease!({
      getAdapter: () => adapter,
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
      const rev1 = createTimeOrderedId()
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
      await expect(getStylesheetPath(adapter)).resolves.toBeNull()

      await publish({
        key: "page-home",
        revisionId: rev1,
        publishedAt: now,
        publishedBy: "test@oberon.invalid",
      })
      const firstPath = await getStylesheetPath(adapter)
      expect(firstPath).not.toBeNull()

      const rev2 = createTimeOrderedId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: rev2,
        data: pageData("text-[#ef4444] hover:grid p-[4px]"),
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

      const rev3 = createTimeOrderedId()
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
      expect(css).toContain(".text-\\[\\#ef4444\\]")
      expect(css).toContain(".hover\\:grid")
      expect(css).toContain(".p-\\[4px\\]")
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
        revisionId: createTimeOrderedId(),
        data: pageData("underline"),
        publish: true,
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await plugin.bootstrap?.()
      const baselinePath = await getStylesheetPath(adapter)

      const noScanAdapter: OberonAdapter = {
        ...adapter,
        listComponents: async () => {
          throw new Error("listComponents should not run during runtime writes")
        },
        getPublishedComponent: async () => {
          throw new Error("getPublishedComponent should not run during runtime writes")
        },
      }

      const publish = plugin.adapter!.publishComponent!({
        getAdapter: () => noScanAdapter,
        next: adapter.publishComponent,
      })
      const publishRelease = plugin.adapter!.publishRelease!({
        getAdapter: () => noScanAdapter,
        next: adapter.publishRelease,
      })

      const revSame = createTimeOrderedId()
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

      const nestedRev = createTimeOrderedId()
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
                className: "flex",
                slot: [{ type: "Text", props: { className: "text-center" } }],
              },
            },
          ],
          root: { props: { title: "Nested" } },
        },
      })

      const releaseId = createTimeOrderedId()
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
      expect(addedCss).toContain(".flex")
      expect(addedCss).toContain(".text-center")
    },
  )

  tailwindTest(
    "includes classes from published Shared components and Exposed className props",
    async ({ expect, adapter, baseCssPath, plugin, create, publish }) => {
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
        revisionId: createTimeOrderedId(),
        publish: true,
        createdAt: updatedAt,
        createdBy: "test",
        data: sharedData,
      })
      await create({
        key: "page-home",
        type: "page",
        path: "/",
        revisionId: createTimeOrderedId(),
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
                [body]: [{ type: "Text", props: { id: "owned-text", className: "flex" } }],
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
      for (const utility of [".block", ".flex", ".italic", ".underline"]) {
        expect(initialCss).toContain(utility)
      }

      const nextRev = createTimeOrderedId()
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

      await createTailwindPlugin({ css: baseCssPath })({
        getAdapter: () => adapter,
        phase: "bootstrap",
      }).bootstrap?.()
      const reconciledResponse = await requestStylesheet(
        plugin,
        adapter,
        await getStylesheetPath(adapter),
      )
      expect(reconciledResponse.status).toBe(200)
      const reconciledCss = await reconciledResponse.text()
      for (const utility of [".block", ".flex", ".underline", ".uppercase"]) {
        expect(reconciledCss).toContain(utility)
      }
      expect(reconciledCss).not.toContain(".italic")
    },
  )

  tailwindTest(
    "fails loudly during bootstrap when KV storage is unavailable",
    async ({ expect, baseCssPath }) => {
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
      const plugin = createTailwindPlugin({ css: baseCssPath })({
        getAdapter: () => adapter,
        phase: "bootstrap",
      })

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
        revisionId: createTimeOrderedId(),
        data: pageData("underline"),
        publish: true,
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })
      await plugin.bootstrap?.()
      const href = await getStylesheetPath(adapter)

      const rev2 = createTimeOrderedId()
      await adapter.saveRevision({
        componentKey: "page-home",
        revisionId: rev2,
        data: pageData("flex"),
        createdAt: now,
        createdBy: "test@oberon.invalid",
      })

      const failingAdapter: OberonAdapter = {
        ...adapter,
        putKV: async () => {
          throw new Error("boom")
        },
      }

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
      expect(retriedCss).toContain(".flex")
    },
  )

  tailwindTest.describe("concurrency and coalescing", { tags: ["ai", "issue-428"] }, () => {
    tailwindTest(
      "coalesces concurrent publishComponent calls without losing classes",
      async ({ expect, adapter, plugin }) => {
        const now = new Date("2025-01-01T00:00:00.000Z")
        const classes = [
          "underline",
          "italic",
          "flex",
          "uppercase",
          "p-[4px]",
          "p-[8px]",
          "text-center",
          "hover:grid",
        ]

        const revisions = await Promise.all(
          classes.map(async (cls, index) => {
            const key = `page-concurrent-${index}`
            const revisionId = createTimeOrderedId()
            await adapter.createComponent({
              key,
              type: "page",
              path: `/concurrent-${index}`,
              revisionId,
              data: pageData(cls),
              publish: false,
              createdAt: now,
              createdBy: "test@oberon.invalid",
            })
            return { key, revisionId }
          }),
        )

        let stateWrites = 0
        const firstWriteGate = Promise.withResolvers<undefined>()
        const firstWriteReached = Promise.withResolvers<undefined>()

        const gatedAdapter: OberonAdapter = {
          ...adapter,
          putKV: async (input) => {
            if (input.key === "state") {
              stateWrites += 1
              if (stateWrites === 1) {
                firstWriteReached.resolve(undefined)
                await firstWriteGate.promise
              }
            }
            return adapter.putKV(input)
          },
        }

        let remainingDbWrites = 0
        const allRemainingDbWritesDone = Promise.withResolvers<undefined>()

        const publish = plugin.adapter!.publishComponent!({
          getAdapter: () => gatedAdapter,
          next: async (input) => {
            const result = await adapter.publishComponent(input)
            if (input.key !== revisions[0]!.key) {
              remainingDbWrites += 1
              if (remainingDbWrites === revisions.length - 1) {
                allRemainingDbWritesDone.resolve(undefined)
              }
            }
            return result
          },
        })

        const firstPublish = publish({
          key: revisions[0]!.key,
          revisionId: revisions[0]!.revisionId,
          publishedAt: now,
          publishedBy: "test@oberon.invalid",
        })

        await firstWriteReached.promise

        const remainingPublishes = revisions.slice(1).map(({ key, revisionId }) =>
          publish({
            key,
            revisionId,
            publishedAt: now,
            publishedBy: "test@oberon.invalid",
          }),
        )

        await allRemainingDbWritesDone.promise
        await Promise.resolve()
        firstWriteGate.resolve(undefined)
        await Promise.all([firstPublish, ...remainingPublishes])

        expect(stateWrites).toBe(2)

        const css = await (
          await requestStylesheet(plugin, adapter, await getStylesheetPath(adapter))
        ).text()
        for (const selector of [
          ".underline",
          ".italic",
          ".flex",
          ".uppercase",
          ".p-\\[4px\\]",
          ".p-\\[8px\\]",
          ".text-center",
          ".hover\\:grid",
        ]) {
          expect(css).toContain(selector)
        }
      },
    )

    tailwindTest(
      "recovers cleanly when a concurrent refresh fails while another publish is queued",
      async ({ expect, adapter, plugin, publish }) => {
        const now = new Date("2025-01-01T00:00:00.000Z")
        await adapter.createComponent({
          key: "page-base",
          type: "page",
          path: "/base",
          revisionId: createTimeOrderedId(),
          data: pageData("underline"),
          publish: true,
          createdAt: now,
          createdBy: "test@oberon.invalid",
        })
        await plugin.bootstrap?.()
        const baselinePath = await getStylesheetPath(adapter)

        const failingRev = createTimeOrderedId()
        await adapter.createComponent({
          key: "page-fail",
          type: "page",
          path: "/fail",
          revisionId: failingRev,
          data: pageData("text-center"),
          publish: false,
          createdAt: now,
          createdBy: "test@oberon.invalid",
        })

        const succeedingRev = createTimeOrderedId()
        await adapter.createComponent({
          key: "page-succeed",
          type: "page",
          path: "/succeed",
          revisionId: succeedingRev,
          data: pageData("flex"),
          publish: false,
          createdAt: now,
          createdBy: "test@oberon.invalid",
        })

        const failingReached = Promise.withResolvers<undefined>()
        const failingGate = Promise.withResolvers<undefined>()

        const failingAdapter: OberonAdapter = {
          ...adapter,
          putKV: async () => {
            failingReached.resolve(undefined)
            await failingGate.promise
            throw new Error("boom")
          },
        }

        const failingPublish = plugin.adapter!.publishComponent!({
          getAdapter: () => failingAdapter,
          next: adapter.publishComponent,
        })

        const queuedDbFinished = Promise.withResolvers<undefined>()

        const queuedPublish = plugin.adapter!.publishComponent!({
          getAdapter: () => adapter,
          next: async (input) => {
            const result = await adapter.publishComponent(input)
            queuedDbFinished.resolve(undefined)
            return result
          },
        })

        const failedPromise = failingPublish({
          key: "page-fail",
          revisionId: failingRev,
          publishedAt: now,
          publishedBy: "test@oberon.invalid",
        })

        await failingReached.promise

        const succeededPromise = queuedPublish({
          key: "page-succeed",
          revisionId: succeedingRev,
          publishedAt: now,
          publishedBy: "test@oberon.invalid",
        })

        await queuedDbFinished.promise
        await Promise.resolve()
        failingGate.resolve(undefined)

        await expect(failedPromise).rejects.toThrow(
          new ResponseError("Failed to update Tailwind styles: boom"),
        )
        await expect(succeededPromise).resolves.toBeDefined()

        const afterQueuedPath = await getStylesheetPath(adapter)
        expect(afterQueuedPath).not.toBe(baselinePath)
        const afterQueuedCss = await (
          await requestStylesheet(plugin, adapter, afterQueuedPath)
        ).text()
        expect(afterQueuedCss).toContain(".underline")
        expect(afterQueuedCss).toContain(".flex")

        await publish({
          key: "page-fail",
          revisionId: failingRev,
          publishedAt: now,
          publishedBy: "test@oberon.invalid",
        })
        const retriedCss = await (
          await requestStylesheet(plugin, adapter, await getStylesheetPath(adapter))
        ).text()
        expect(retriedCss).toContain(".underline")
        expect(retriedCss).toContain(".flex")
        expect(retriedCss).toContain(".text-center")
      },
    )
  })

  tailwindTest.describe("custom app.css bootstrap", { tags: ["ai"] }, () => {
    tailwindTest(
      "compiles app.css @theme inline, @custom-variant dark, and @plugin classes during bootstrap without preflight or @font-face",
      async ({ expect, adapter }) => {
        await withCssFixture(async ({ cssPath }) => {
          const now = new Date("2025-01-01T00:00:00.000Z")
          const configuredPlugin = createTailwindPlugin({ css: cssPath })({
            getAdapter: () => adapter,
            phase: "bootstrap",
          })

          await adapter.createComponent({
            key: "page-themed",
            type: "page",
            path: "/themed",
            revisionId: createTimeOrderedId(),
            data: pageData("bg-brand dark:bg-surface custom-badge"),
            publish: true,
            createdAt: now,
            createdBy: "test@oberon.invalid",
          })

          await configuredPlugin.bootstrap?.()

          const css = await (
            await requestStylesheet(configuredPlugin, adapter, await getStylesheetPath(adapter))
          ).text()

          expect(css).toContain("@layer utilities")
          expect(css).toContain(".bg-brand")
          expect(css).toContain("var(--brand)")
          expect(css).toContain(".dark\\:bg-surface")
          expect(css).toContain(":is(.dark *)")
          expect(css).toContain(".custom-badge")
          expect(css).not.toContain("@font-face")
        })
      },
    )

    tailwindTest(
      "rebuilds styles during bootstrap when app.css changes without published class changes",
      async ({ expect, adapter }) => {
        await withCssFixture(async ({ cssPath }) => {
          const now = new Date("2025-01-01T00:00:00.000Z")
          await adapter.createComponent({
            key: "page-css-change",
            type: "page",
            path: "/css-change",
            revisionId: createTimeOrderedId(),
            data: pageData("bg-brand"),
            publish: true,
            createdAt: now,
            createdBy: "test@oberon.invalid",
          })

          const firstPlugin = createTailwindPlugin({ css: cssPath })({
            getAdapter: () => adapter,
            phase: "bootstrap",
          })
          await firstPlugin.bootstrap?.()
          const firstHash = await getActiveHash(adapter)
          expect(firstHash).toBeTruthy()

          await writeFile(
            cssPath,
            [
              '@import "tailwindcss";',
              "@theme inline {",
              "  --color-brand: var(--brand-v2);",
              "}",
              "",
            ].join("\n"),
          )

          const secondPlugin = createTailwindPlugin({ css: cssPath })({
            getAdapter: () => adapter,
            phase: "bootstrap",
          })
          await secondPlugin.bootstrap?.()
          const secondHash = await getActiveHash(adapter)
          expect(secondHash).toBeTruthy()
          expect(secondHash).not.toBe(firstHash)

          const css = await (
            await requestStylesheet(secondPlugin, adapter, await getStylesheetPath(adapter))
          ).text()
          expect(css).toContain("var(--brand-v2)")
        })
      },
    )
  })
})

async function withCssFixture(
  run: (fixture: {
    dir: string
    cssPath: string
    importedCssPath: string
    pluginPath: string
  }) => Promise<void>,
) {
  const tmpRoot = resolve(rootDirectory, ".tmp")
  await mkdir(tmpRoot, { recursive: true })
  const dir = await mkdtemp(join(tmpRoot, "tailwind-fixture-"))
  const importedCssPath = join(dir, "tokens.css")
  const pluginPath = join(dir, "custom-plugin.mjs")
  const cssPath = join(dir, "app.css")

  await writeFile(
    importedCssPath,
    [
      "@theme inline {",
      "  --color-brand: var(--brand);",
      "  --color-surface: var(--surface);",
      "}",
      "",
    ].join("\n"),
  )
  await writeFile(
    pluginPath,
    [
      "export default function ({ addUtilities }) {",
      '  addUtilities({ ".custom-badge": { display: "inline-flex" } })',
      "}",
      "",
    ].join("\n"),
  )
  await writeFile(
    cssPath,
    [
      '@import "tailwindcss";',
      '@import "./tokens.css";',
      '@plugin "./custom-plugin.mjs";',
      "@custom-variant dark (&:is(.dark *));",
      "@font-face { font-family: TestFont; src: local('Arial'); }",
      "",
    ].join("\n"),
  )

  try {
    await run({ dir, cssPath, importedCssPath, pluginPath })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test.describe("bundler integrations and app.css resolution", { tags: ["ai"] }, () => {
  test("generates a bundled entry module with stylesheets, plugins, and CSS dependencies", async ({
    expect,
  }) => {
    await withCssFixture(async ({ cssPath, importedCssPath }) => {
      const dependencies: string[] = []
      const code = await generateTailwindEntryModule(cssPath, {
        onDependency: (dep) => {
          dependencies.push(dep)
        },
      })

      expect(code).toContain("export const tailwindEntry = {")
      expect(code).toContain("custom-plugin.mjs")
      expect(dependencies).toContain(cssPath)
      expect(dependencies).toContain(importedCssPath)
    })
  })

  test("traces and loads @plugin directives with options", async ({ expect }) => {
    const tmpRoot = resolve(rootDirectory, ".tmp")
    await mkdir(tmpRoot, { recursive: true })
    const dir = await mkdtemp(join(tmpRoot, "tailwind-options-plugin-"))
    const pluginPath = join(dir, "options-plugin.mjs")
    const cssPath = join(dir, "app.css")

    await writeFile(
      pluginPath,
      [
        'import plugin from "tailwindcss/plugin"',
        "export default plugin.withOptions((options = {}) => ({ addUtilities }) => {",
        '  const name = options.name ?? "opt"',
        '  addUtilities({ [`.${name}-badge`]: { display: "block" } })',
        "})",
        "",
      ].join("\n"),
    )
    await writeFile(
      cssPath,
      [
        '@import "tailwindcss";',
        '@plugin "./options-plugin.mjs" {',
        '  name: "custom";',
        "}",
        "",
      ].join("\n"),
    )

    try {
      const code = await generateTailwindEntryModule(cssPath)
      expect(code).toContain("options-plugin.mjs")

      const entry = await loadTailwindEntryFromDisk(cssPath)
      expect(Object.keys(entry.modules)).toHaveLength(1)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  test("fails loudly when a @plugin module exports a non-plugin value", async ({ expect }) => {
    const tmpRoot = resolve(rootDirectory, ".tmp")
    await mkdir(tmpRoot, { recursive: true })
    const dir = await mkdtemp(join(tmpRoot, "tailwind-invalid-plugin-"))
    const badPluginPath = join(dir, "bad-plugin.mjs")
    const cssPath = join(dir, "app.css")

    await writeFile(badPluginPath, 'export default "not-a-plugin"\n')
    await writeFile(cssPath, '@import "tailwindcss";\n@plugin "./bad-plugin.mjs";\n')

    try {
      await expect(loadTailwindEntryFromDisk(cssPath)).rejects.toThrow(
        "Invalid Tailwind module export",
      )
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  test("withTailwind adds the turbopack rule for static and function Next configs", async ({
    expect,
  }) => {
    const cssPath = resolve(rootDirectory, ".tmp/app.css")
    const wrap = withTailwind({ css: cssPath })

    const staticResult = wrap({
      reactStrictMode: true,
      turbopack: {
        rules: {
          "*.svg": { loaders: ["@svgr/webpack"], as: "*.js" },
        },
      },
    })

    expect(staticResult).toMatchObject({
      reactStrictMode: true,
      turbopack: {
        rules: {
          "*.svg": { loaders: ["@svgr/webpack"], as: "*.js" },
          "*.oberon-tailwind.js": {
            loaders: [
              {
                loader: "@oberoncms/plugin-tailwind/loader",
                options: { css: cssPath },
              },
            ],
            as: "*.js",
          },
        },
      },
    })

    const asyncWrapped = wrap(async () => ({ reactStrictMode: false }))
    expect(typeof asyncWrapped).toBe("function")
    if (typeof asyncWrapped === "function") {
      const resolvedConfig = await asyncWrapped("phase-production-build", {})
      expect(resolvedConfig.turbopack?.rules?.["*.oberon-tailwind.js"]).toBeDefined()
    }
  })

  test("oberonTailwindLoader generates module code, registers dependencies, and validates options", async ({
    expect,
  }) => {
    await withCssFixture(async ({ dir, cssPath, importedCssPath }) => {
      const dependencies: string[] = []
      const code = await new Promise<string>((resolvePromise, rejectPromise) => {
        oberonTailwindLoader.call({
          resourcePath: join(dir, "entry.oberon-tailwind.js"),
          getOptions: () => ({ css: cssPath }),
          addDependency: (dep) => {
            dependencies.push(dep)
          },
          async: () => (error, result) => {
            if (error) rejectPromise(error)
            else resolvePromise(result ?? "")
          },
        })
      })

      expect(code).toContain("export const tailwindEntry = {")
      expect(dependencies).toContain(cssPath)
      expect(dependencies).toContain(importedCssPath)

      await expect(
        new Promise<string>((resolvePromise, rejectPromise) => {
          oberonTailwindLoader.call({
            resourcePath: join(dir, "entry.oberon-tailwind.js"),
            getOptions: () => ({}),
            addDependency: () => {},
            async: () => (error, result) => {
              if (error) rejectPromise(error)
              else resolvePromise(result ?? "")
            },
          })
        }),
      ).rejects.toThrow("requires a `css` option")
    })
  })

  test("oberonTailwind Vite plugin scopes to non-client environments and loads marker modules", async ({
    expect,
  }) => {
    await withCssFixture(async ({ dir, cssPath, importedCssPath }) => {
      const plugin = oberonTailwind({ css: cssPath })

      const applyToEnvironment = plugin.applyToEnvironment
      if (typeof applyToEnvironment === "function") {
        expect(applyToEnvironment(fromPartial({ name: "client" }))).toBe(false)
        expect(applyToEnvironment(fromPartial({ name: "ssr" }))).toBe(true)
      }

      const configEnvironment = plugin.configEnvironment
      if (typeof configEnvironment === "function") {
        expect(
          configEnvironment.call(fromPartial({}), "client", fromPartial({}), fromPartial({})),
        ).toBeUndefined()
        expect(
          configEnvironment.call(
            fromPartial({}),
            "ssr",
            fromPartial({ resolve: {} }),
            fromPartial({}),
          ),
        ).toEqual({
          resolve: { noExternal: ["@oberoncms/plugin-tailwind"] },
        })
      }

      const watchFiles: string[] = []
      const loadHook = plugin.load
      if (typeof loadHook === "function") {
        expect(
          await loadHook.call(
            fromPartial({ addWatchFile: (file: string) => watchFiles.push(file) }),
            join(dir, "other.js"),
          ),
        ).toBeUndefined()

        const loaded = await loadHook.call(
          fromPartial({ addWatchFile: (file: string) => watchFiles.push(file) }),
          `${join(dir, "entry.oberon-tailwind.js")}?v=123`,
        )

        expect(loaded).toContain("export const tailwindEntry = {")
        expect(watchFiles).toContain(cssPath)
        expect(watchFiles).toContain(importedCssPath)
      }
    })
  })
})
