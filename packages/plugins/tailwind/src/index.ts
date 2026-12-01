import "server-cli-only"
import { createHash } from "crypto"

import {
  type OberonPlugin,
  type OberonPluginAdapter,
  type PageData,
  ResponseError,
} from "@oberoncms/core"
import { walkStep } from "walkjs"
import { z } from "zod"

import { name, version } from "../package.json" with { type: "json" }
import { buildCss } from "./compiler"

const tailwindStateSchema = z.object({
  activeHash: z.string().nullable(),
  classes: z.array(z.string()),
})

const classDelimiter = /\s+/u

function collectTailwindClasses(data: PageData, classes = new Set<string>()) {
  for (const node of walkStep(data)) {
    if (node.key !== "className" || typeof node.val !== "string") {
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
  adapter: Pick<OberonPluginAdapter, "listComponents" | "getComponent">,
) {
  const classes = new Set<string>()
  for (const { key } of await adapter.listComponents()) {
    const component = await adapter.getComponent({ key })
    if (!component) continue
    collectTailwindClasses(component.data, classes)
  }

  return [...classes].sort()
}

async function writeStyles(adapter: Pick<OberonPluginAdapter, "putKV">, classes: string[]) {
  const css = await buildCss(classes)
  const hash = createHash("sha256").update(css).digest("hex")
  await adapter.putKV({ namespace: name, key: `asset:${hash}`, value: css })
  await adapter.putKV({ namespace: name, key: "state", value: { activeHash: hash, classes } })
}

async function syncStyles(
  adapter: Pick<OberonPluginAdapter, "listComponents" | "getKV" | "getComponent" | "putKV">,
) {
  const classes = await getAllPublishedClasses(adapter)
  const state = await getState(adapter)

  if (!classes.length) {
    if (state.activeHash === null && state.classes.length === 0) {
      return
    }

    await adapter.putKV({ namespace: name, key: "state", value: { activeHash: null, classes: [] } })
    return
  }

  const unchanged =
    classes.length === state.classes.length &&
    classes.every((className, index) => className === state.classes[index])

  if (unchanged && (await getAsset(adapter, state.activeHash))) {
    return
  }

  await writeStyles(adapter, classes)
}

async function mergeComponentStyles(
  adapter: Pick<OberonPluginAdapter, "getKV" | "putKV">,
  data: PageData,
) {
  const componentClasses = collectTailwindClasses(data)
  const state = await getState(adapter)

  if (!componentClasses.size && !state.classes.length) {
    return
  }

  const existing = new Set(state.classes)
  const merged = new Set([...existing, ...componentClasses])

  if (merged.size === existing.size && state.activeHash !== null) {
    return
  }

  await writeStyles(adapter, [...merged].sort())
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

async function refreshStyles(
  getAdapter: () => Pick<OberonPluginAdapter, "getKV" | "putKV">,
  data: PageData,
) {
  try {
    await mergeComponentStyles(getAdapter(), data)
  } catch (error) {
    throw toResponseError(error, "Failed to update Tailwind styles")
  }
}

export const plugin: OberonPlugin = ({ getAdapter: getBootstrapAdapter }) => ({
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
      await syncStyles(getBootstrapAdapter())
    } catch (error) {
      throw toResponseError(error, "Failed to prepare Tailwind styles")
    }
  },
  adapter: {
    addComponent:
      ({ getAdapter, next }) =>
      async (component) => {
        await next(component)
        await refreshStyles(getAdapter, component.data)
      },
    updateComponent:
      ({ getAdapter, next }) =>
      async (component) => {
        await next(component)
        await refreshStyles(getAdapter, component.data)
      },
  },
})
