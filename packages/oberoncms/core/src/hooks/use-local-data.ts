import { Config, Data } from "@puckeditor/core"
import { encode } from "@tohuhono/utils"
import { useLocalStorage } from "@tohuhono/utils/use-local-storage"
import { useCallback, useRef, useState, useSyncExternalStore } from "react"

import { isSharedComponentKey } from "../lib/shared-components"

const STORAGE_PREFIX = "oberon:"

function isData(value: unknown): value is Data {
  return (
    typeof value === "object" &&
    value !== null &&
    "content" in value &&
    Array.isArray(value.content) &&
    "root" in value
  )
}

function getLocalDataKey(path: string, config: Config) {
  const componentKeys = Object.keys(config.components).filter((name) => !isSharedComponentKey(name))
  return `${encode(componentKeys.join("-"))}:${path}`
}

function parseLocalData(maybeData: string | null) {
  try {
    const rawParsed = maybeData ? JSON.parse(maybeData) : null
    return isData(rawParsed) ? rawParsed : null
  } catch {
    return null
  }
}

export const useLocalData = (path: string, config: Config) => {
  const cachedSnapshot = useRef<{
    raw: string | null
    data: Data | null
  } | null>(null)

  const key = getLocalDataKey(path, config)

  const parser = useCallback((maybeData: string | null) => {
    const cached = cachedSnapshot.current

    if (cached && cached.raw === maybeData) {
      return cached.data
    }

    const parsed = parseLocalData(maybeData)
    cachedSnapshot.current = { raw: maybeData, data: parsed }

    return parsed
  }, [])

  return useLocalStorage(key, { parser })
}

export function useEditorDraft(path: string, config: Config, initialData: Data) {
  const storageKey = `${STORAGE_PREFIX}${getLocalDataKey(path, config)}`
  const [editorData] = useState(
    () => parseLocalData(localStorage.getItem(storageKey)) ?? initialData,
  )

  const setLocalData = useCallback(
    (nextData: Data | null) => {
      if (nextData === null) {
        localStorage.removeItem(storageKey)
      } else {
        localStorage.setItem(storageKey, JSON.stringify(nextData))
      }
      window.dispatchEvent(new Event("local-storage-update"))
    },
    [storageKey],
  )

  return [editorData, setLocalData] as const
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
