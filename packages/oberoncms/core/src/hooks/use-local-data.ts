import { Config, Data } from "@puckeditor/core"
import { encode } from "@tohuhono/utils"
import { useLocalStorage } from "@tohuhono/utils/use-local-storage"
import { useContext, useCallback, useRef, useSyncExternalStore } from "react"

import { SessionContext } from "../components/provider"
import { isSharedComponentKey } from "../lib/shared-components"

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

  const componentKeys = Object.keys(config.components).filter((name) => !isSharedComponentKey(name))
  const session = useContext(SessionContext)
  const key = `${encode(JSON.stringify([session?.userId, componentKeys]))}:${path}`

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
export function useClientReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
