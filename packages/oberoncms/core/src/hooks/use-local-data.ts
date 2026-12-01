import { Config, Data } from "@puckeditor/core"
import { encode } from "@tohuhono/utils"
import { useLocalStorage } from "@tohuhono/utils/use-local-storage"
import { useCallback, useRef, useSyncExternalStore } from "react"
import { z } from "zod"

import {
  SharedComponentDataSchema,
  SharedExposureSchema,
  type SharedComponentData,
} from "../lib/dtd"

function isData(value: unknown): value is Data {
  return (
    typeof value === "object" &&
    value !== null &&
    "content" in value &&
    Array.isArray(value.content) &&
    "root" in value
  )
}

export const useLocalData = (path: string, config: Config) => {
  const cachedSnapshot = useRef<{
    raw: string | null
    data: Data | null
  } | null>(null)

  const key = `${encode(Object.keys(config.components).join("-"))}:${path}`

  const parser = useCallback((maybeData: string | null) => {
    const cached = cachedSnapshot.current

    if (cached && cached.raw === maybeData) {
      return cached.data
    }

    try {
      const rawParsed = maybeData ? JSON.parse(maybeData) : null
      const parsed = isData(rawParsed) ? rawParsed : null
      cachedSnapshot.current = { raw: maybeData, data: parsed }

      return parsed
    } catch {
      return null
    }
  }, [])

  return useLocalStorage(key, { parser })
}

const STORAGE_PREFIX = "oberon:"

const SharedComponentDraftSchema = SharedComponentDataSchema.extend({
  name: z.string(),
  exposures: z.array(SharedExposureSchema.extend({ label: z.string() })),
})

function parseSharedComponentDraft(maybeData: string | null): SharedComponentData | null {
  if (!maybeData) return null

  try {
    const parsed = SharedComponentDraftSchema.safeParse(JSON.parse(maybeData))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function useLocalSharedComponent(key: string) {
  return useLocalStorage(`shared:${key}`, { parser: parseSharedComponentDraft })
}

export function clearLocalSharedComponent(key: string) {
  localStorage.removeItem(`${STORAGE_PREFIX}shared:${key}`)
}

export function clearLocalData(path: string) {
  const suffix = `:${path}`
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (
      key?.startsWith(STORAGE_PREFIX) &&
      key.endsWith(suffix) &&
      key.indexOf(":", STORAGE_PREFIX.length) === key.length - suffix.length
    ) {
      localStorage.removeItem(key)
    }
  }
}

const subscribe = () => () => {}
export function useBrowserDraftsReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
