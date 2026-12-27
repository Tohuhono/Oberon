import { useMutation, useQuery } from "@tanstack/react-query"

import type { OberonPageMapping } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { useRefresh } from "./use-oberon"

const selectPagePathMap = (pages: OberonPageMapping[]) =>
  new Map(pages.map((page) => [page.componentKey, page.path]))

export function usePages() {
  const query = useQuery(rpc.pages.list.queryOptions())
  return {
    ...query,
    pages: query.data ?? [],
  }
}

export function usePagePathMap() {
  return useQuery(rpc.pages.list.queryOptions({ select: selectPagePathMap }))
}

export function useAddPage({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void
  onError?: (error: Error) => void
} = {}) {
  const refresh = useRefresh(rpc.pages.key(), rpc.components.key(), rpc.releases.key())
  return useMutation(
    rpc.pages.add.mutationOptions({
      onError,
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useCopyPage() {
  const refresh = useRefresh(rpc.pages.key(), rpc.components.key(), rpc.releases.key())
  return useMutation(rpc.pages.copy.mutationOptions({ onSuccess: refresh }))
}

export function useRenamePage() {
  const refresh = useRefresh(rpc.pages.key(), rpc.components.key(), rpc.releases.key())
  return useMutation(
    rpc.pages.rename.mutationOptions({ meta: { inlineError: true }, onSuccess: refresh }),
  )
}
