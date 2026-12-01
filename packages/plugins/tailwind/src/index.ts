import "server-cli-only"
import { createHash } from "crypto"

import {
  type OberonComponentRecord,
  type OberonPlugin,
  type OberonPluginAdapter,
  ResponseError,
} from "@oberoncms/core"
import { walkStep } from "walkjs"
import { z } from "zod"

import { name, version } from "../package.json" with { type: "json" }
import { buildCss } from "./compiler"

const tailwindStateSchema = z.object({
  activeHash: z.string().nullable(),
  classes: z.array(z.string()),
  exposedClassKeys: z.array(z.string()).default([]),
})

const classDelimiter = /\s+/u

function collectExposedClassKeys(component: OberonComponentRecord, keys = new Set<string>()) {
  if (component.type !== "shared") {
    return keys
  }

  for (const exposure of component.data.exposures) {
    if (exposure.prop === "className") {
      keys.add(exposure.key)
    }
  }

  return keys
}

function collectTailwindClasses(
  data: OberonComponentRecord["data"],
  exposedClassKeys = new Set<string>(),
  classes = new Set<string>(),
) {
  for (const node of walkStep(data)) {
    if (
      typeof node.val !== "string" ||
      (node.key !== "className" && !exposedClassKeys.has(String(node.key)))
    ) {
      continue
    }

    for (const cls of node.val.split(classDelimiter)) {
      if (cls) classes.add(cls)
    }
  }

  return classes
}

export function extractTailwindClasses(
  data: OberonComponentRecord["data"],
  exposedClassKeys = new Set<string>(),
) {
  return [...collectTailwindClasses(data, exposedClassKeys)].sort()
}

async function getState(adapter: Pick<OberonPluginAdapter, "getKV">) {
  const parsed = tailwindStateSchema.safeParse(
    await adapter.getKV({ namespace: name, key: "state" }),
  )

  return parsed.success ? parsed.data : { activeHash: null, classes: [], exposedClassKeys: [] }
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
  const components: OberonComponentRecord[] = []
  for (const { key } of await adapter.listComponents()) {
    const component = await adapter.getComponent({ key })
    if (component) components.push(component)
  }

  const exposedClassKeys = new Set<string>()
  for (const component of components) {
    collectExposedClassKeys(component, exposedClassKeys)
  }

  const classes = new Set<string>()
  for (const { data } of components) {
    collectTailwindClasses(data, exposedClassKeys, classes)
  }

  return {
    classes: [...classes].sort(),
    exposedClassKeys: [...exposedClassKeys].sort(),
  }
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

async function writeStyles(
  adapter: Pick<OberonPluginAdapter, "putKV">,
  classes: string[],
  exposedClassKeys: string[],
) {
  const css = await buildCss(classes)
  const hash = createHash("sha256").update(css).digest("hex")
  await adapter.putKV({ namespace: name, key: `asset:${hash}`, value: css })
  await writeState(adapter, { activeHash: hash, classes, exposedClassKeys })
}

async function updateStyleState(
  adapter: Pick<OberonPluginAdapter, "putKV">,
  state: z.infer<typeof tailwindStateSchema>,
  next: {
    classes: string[]
    exposedClassKeys: string[]
    hasActiveAsset: boolean
  },
) {
  const exposedUnchanged = arraysEqual(next.exposedClassKeys, state.exposedClassKeys)
  const classesUnchanged = arraysEqual(next.classes, state.classes)

  if (!next.classes.length) {
    if (state.activeHash !== null || state.classes.length > 0 || !exposedUnchanged) {
      await writeState(adapter, {
        activeHash: null,
        classes: [],
        exposedClassKeys: next.exposedClassKeys,
      })
    }
    return
  }

  if (classesUnchanged && next.hasActiveAsset) {
    if (!exposedUnchanged) {
      await writeState(adapter, {
        activeHash: state.activeHash,
        classes: next.classes,
        exposedClassKeys: next.exposedClassKeys,
      })
    }
    return
  }

  await writeStyles(adapter, next.classes, next.exposedClassKeys)
}

async function syncStyles(
  adapter: Pick<OberonPluginAdapter, "listComponents" | "getKV" | "getComponent" | "putKV">,
) {
  const { classes, exposedClassKeys } = await getAllPublishedClasses(adapter)
  const state = await getState(adapter)
  const hasActiveAsset =
    classes.length > 0 &&
    arraysEqual(classes, state.classes) &&
    Boolean(await getAsset(adapter, state.activeHash))

  await updateStyleState(adapter, state, { classes, exposedClassKeys, hasActiveAsset })
}

async function mergeComponentStyles(
  adapter: Pick<OberonPluginAdapter, "getKV" | "putKV">,
  component: OberonComponentRecord,
) {
  const state = await getState(adapter)
  const mergedExposed = collectExposedClassKeys(component, new Set(state.exposedClassKeys))
  const componentClasses = collectTailwindClasses(component.data, mergedExposed)
  const mergedClasses = new Set([...state.classes, ...componentClasses])

  await updateStyleState(adapter, state, {
    classes: mergedClasses.size > state.classes.length ? [...mergedClasses].sort() : state.classes,
    exposedClassKeys:
      mergedExposed.size > state.exposedClassKeys.length
        ? [...mergedExposed].sort()
        : state.exposedClassKeys,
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

async function refreshStyles(
  getAdapter: () => Pick<OberonPluginAdapter, "getKV" | "putKV">,
  component: OberonComponentRecord,
) {
  try {
    await mergeComponentStyles(getAdapter(), component)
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
        await refreshStyles(getAdapter, component)
      },
    updateComponent:
      ({ getAdapter, next }) =>
      async (component) => {
        await next(component)
        await refreshStyles(getAdapter, component)
      },
  },
})
