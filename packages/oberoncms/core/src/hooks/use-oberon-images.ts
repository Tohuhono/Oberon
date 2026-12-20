import { useQuery, useMutation } from "@tanstack/react-query"

import { rpc } from "../lib/rpc-client"
import { useRefresh } from "./use-oberon"
export function useOberonImages() {
  const list = useQuery(rpc.images.list.queryOptions())
  const refresh = useRefresh(rpc.images.key())
  const upload = useMutation(rpc.images.add.mutationOptions({ onSuccess: refresh }))
  return {
    error: list.error,
    retry: list.refetch,
    images: list.isSuccess ? list.data : undefined,
    loading: list.isLoading || upload.isPending,
    addImage: upload.mutateAsync,
  }
}
