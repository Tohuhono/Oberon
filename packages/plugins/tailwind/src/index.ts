import "server-cli-only"
import { createHash } from "crypto"

import {
  isExposedPropKey,
  type OberonPlugin,
  type OberonPluginAdapter,
  type PageData,
  ResponseError,
} from "@oberoncms/core"
import { walkStep } from "walkjs"
import { z } from "zod"

import { name, version } from "../package.json" with { type: "json" }
import { createCssBuilder } from "./compiler"
import { tailwindEntry } from "./entry.oberon-tailwind"

const tailwindStateSchema = z.object({
  activeHash: z.string().nullable(),
  classes: z.array(z.string()),
})

const classDelimiter = /\s+/u

function collectTailwindClasses(data: PageData, classes = new Set<string>()) {
  for (const node of walkStep(data)) {
    if (
      typeof node.val !== "string" ||
      (node.key !== "className" && !isExposedPropKey(node.key, "className"))
    ) {
      continue
    }

    for (const cls of node.val.split(classDelimiter)) {
      if (cls) classes.add(cls)
    }
  }

  return classes
}

export function extractTailwindClasses(data: PageData) {
  return [...collectTailwindClasses(data)].sort()
}

async function getState(adapter: Pick<OberonPluginAdapter, "getKV">) {
  const parsed = tailwindStateSchema.safeParse(
    await adapter.getKV({ namespace: name, key: "state" }),
  )

  return parsed.success ? parsed.data : { activeHash: null, classes: [] }
}

async function getAsset(
  adapter: Pick<OberonPluginAdapter, "getKV">,
  hash: string | null | undefined,
) {
  if (!hash) {
    return null
  }

  const asset = await adapter.getKV({ namespace: name, key: `asset:${hash}` })

  return typeof asset === "string" ? asset : null
}

async function getAllPublishedClasses(
  adapter: Pick<OberonPluginAdapter, "listComponents" | "getPublishedComponent">,
) {
  const classes = new Set<string>()
  for (const { key, publishedRevisionId } of await adapter.listComponents()) {
    if (!publishedRevisionId) continue
    const component = await adapter.getPublishedComponent({ key })
    if (component) collectTailwindClasses(component.publishedData, classes)
  }

  return [...classes].sort()
}

function arraysEqual(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

async function writeState(
  adapter: Pick<OberonPluginAdapter, "putKV">,
  state: z.infer<typeof tailwindStateSchema>,
) {
  await adapter.putKV({
    namespace: name,
    key: "state",
    value: state,
  })
}

type CssBuilder = ReturnType<typeof createCssBuilder>

async function writeStyles(
  adapter: Pick<OberonPluginAdapter, "putKV">,
  buildCss: CssBuilder,
  classes: string[],
) {
  const css = await buildCss(classes)
  const hash = createHash("sha256").update(css).digest("hex")
  await adapter.putKV({ namespace: name, key: `asset:${hash}`, value: css })
  await writeState(adapter, { activeHash: hash, classes })
}

async function updateStyleState(
  adapter: Pick<OberonPluginAdapter, "putKV">,
  buildCss: CssBuilder,
  state: z.infer<typeof tailwindStateSchema>,
  next: {
    classes: string[]
    hasActiveAsset: boolean
  },
) {
  const classesUnchanged = arraysEqual(next.classes, state.classes)

  if (!next.classes.length) {
    if (state.activeHash !== null || state.classes.length > 0) {
      await writeState(adapter, {
        activeHash: null,
        classes: [],
      })
    }
    return
  }

  if (classesUnchanged && next.hasActiveAsset) {
    return
  }

  await writeStyles(adapter, buildCss, next.classes)
}

async function syncStyles(
  adapter: Pick<
    OberonPluginAdapter,
    "listComponents" | "getKV" | "getPublishedComponent" | "putKV"
  >,
  buildCss: CssBuilder,
) {
  const classes = await getAllPublishedClasses(adapter)
  const state = await getState(adapter)
  const hasActiveAsset =
    classes.length > 0 &&
    arraysEqual(classes, state.classes) &&
    Boolean(await getAsset(adapter, state.activeHash))

  await updateStyleState(adapter, buildCss, state, { classes, hasActiveAsset })
}

async function mergeComponentStyles(
  adapter: Pick<OberonPluginAdapter, "getKV" | "putKV">,
  buildCss: CssBuilder,
  dataList: PageData[],
) {
  const state = await getState(adapter)
  const mergedClasses = new Set(state.classes)
  for (const data of dataList) {
    collectTailwindClasses(data, mergedClasses)
  }

  await updateStyleState(adapter, buildCss, state, {
    classes: mergedClasses.size > state.classes.length ? [...mergedClasses].sort() : state.classes,
    hasActiveAsset: state.activeHash !== null,
  })
}

function toResponseError(error: unknown, fallbackMessage: string) {
  if (error instanceof ResponseError) {
    return error
  }

  return new ResponseError(
    error instanceof Error && error.message
      ? `${fallbackMessage}: ${error.message}`
      : fallbackMessage,
  )
}

function createRefreshQueue(buildCss: CssBuilder) {
  const queue: Array<{
    getAdapter: () => Pick<OberonPluginAdapter, "getKV" | "putKV">
    dataList: PageData[]
    waiters: Array<{ resolve: () => void; reject: (error: unknown) => void }>
  }> = []

  let draining = false

  async function drain() {
    if (draining) return
    draining = true
    try {
      while (queue.length > 0) {
        const job = queue.shift()
        if (!job) break
        try {
          await mergeComponentStyles(job.getAdapter(), buildCss, job.dataList)
          for (const waiter of job.waiters) waiter.resolve()
        } catch (error) {
          const responseError = toResponseError(error, "Failed to update Tailwind styles")
          for (const waiter of job.waiters) waiter.reject(responseError)
        }
      }
    } finally {
      draining = false
    }
  }

  return function refreshStyles(
    getAdapter: () => Pick<OberonPluginAdapter, "getKV" | "putKV">,
    dataList: PageData[],
  ) {
    if (!dataList.length) return Promise.resolve()

    return new Promise<void>((resolve, reject) => {
      const tail = queue.at(-1)
      if (tail && tail.getAdapter === getAdapter) {
        tail.dataList.push(...dataList)
        tail.waiters.push({ resolve, reject })
      } else {
        queue.push({
          getAdapter,
          dataList: [...dataList],
          waiters: [{ resolve, reject }],
        })
      }
      void drain()
    })
  }
}

export function createTailwindPlugin(options?: { css?: string }): OberonPlugin {
  return ({ getAdapter: getBootstrapAdapter, phase }) => {
    const buildCss = createCssBuilder(async () => {
      if (phase === "bootstrap" && !tailwindEntry.isBundled && options?.css) {
        const { loadTailwindEntryFromDisk } = await import(
          /* turbopackIgnore: true */
          /* webpackIgnore: true */
          "./resolve"
        )
        return loadTailwindEntryFromDisk(options.css)
      }
      return tailwindEntry
    })
    const refreshStyles = createRefreshQueue(buildCss)

    return {
      name,
      version,
      handlers: {
        tailwind: (adapter) => ({
          GET: async (request) => {
            try {
              const pathname = new URL(request.url).pathname
              const filename = pathname.split("/").pop()
              const hash = filename?.endsWith(".css") ? filename.slice(0, -4) : undefined
              const css = await getAsset(adapter, hash)

              if (!css) {
                return new Response("", {
                  status: 404,
                  headers: {
                    "Cache-Control": "no-store",
                    "Content-Type": "text/css; charset=utf-8",
                  },
                })
              }

              return new Response(css, {
                status: 200,
                headers: {
                  "Cache-Control": "public, max-age=31536000, immutable",
                  "Content-Type": "text/css; charset=utf-8",
                },
              })
            } catch {
              return new Response("", {
                status: 404,
                headers: {
                  "Cache-Control": "no-store",
                  "Content-Type": "text/css; charset=utf-8",
                },
              })
            }
          },
        }),
      },
      bootstrap: async () => {
        try {
          await syncStyles(getBootstrapAdapter(), buildCss)
        } catch (error) {
          throw toResponseError(error, "Failed to prepare Tailwind styles")
        }
      },
      adapter: {
        createComponent:
          ({ getAdapter, next }) =>
          async (input) => {
            const created = await next(input)
            if (created.publishedData) {
              await refreshStyles(getAdapter, [created.publishedData])
            }
            return created
          },
        publishComponent:
          ({ getAdapter, next }) =>
          async (input) => {
            const published = await next(input)
            await refreshStyles(getAdapter, [published.publishedData])
            return published
          },
        publishRelease:
          ({ getAdapter, next }) =>
          async (input) => {
            const result = await next(input)
            await refreshStyles(
              getAdapter,
              result.publishedComponents.map(({ data }) => data),
            )
            return result
          },
      },
    }
  }
}

export const plugin: OberonPlugin = createTailwindPlugin()
