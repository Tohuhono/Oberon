import { useQuery, useMutation } from "@tanstack/react-query"

import { rpc } from "../lib/rpc-client"
import { useRefresh } from "./use-oberon"

export function useImages() {
  const query = useQuery(rpc.images.list.queryOptions())
  return {
    ...query,
    images: query.data ?? [],
  }
}

export function useDeleteImage() {
  const refresh = useRefresh(rpc.images.key())
  return useMutation(rpc.images.delete.mutationOptions({ onSuccess: refresh }))
}

export function useOberonImages() {
  const list = useQuery(rpc.images.list.queryOptions())
  const refresh = useRefresh(rpc.images.key())
  const upload = useMutation(
    rpc.images.add.mutationOptions({ meta: { inlineError: true }, onSuccess: refresh }),
  )
  return {
    error: list.error,
    retry: list.refetch,
    images: list.data,
    loading: list.isLoading || upload.isPending,
    addImage: upload.mutateAsync,
  }
}
