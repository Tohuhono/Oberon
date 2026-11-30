import { Config, Data } from "@puckeditor/core"
import { encode } from "@tohuhono/utils"
import { useLocalStorage } from "@tohuhono/utils/use-local-storage"
import { useCallback, useRef, useSyncExternalStore } from "react"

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

  const key = localDataKey(path, config)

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

function localDataKey(path: string, config: Config) {
  return `${encode(Object.keys(config.components).join("-"))}:${path}`
}

export function clearLocalData(path: string, config: Config) {
  localStorage.removeItem(`oberon:${localDataKey(path, config)}`)
}

const subscribe = () => () => {}
export function useBrowserDraftsReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
