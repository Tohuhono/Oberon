import { Render, type Config, type Data } from "@puckeditor/core"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { withSharedComponents } from "../components/shared-components/render"
import type { OberonClientConfig, OberonSharedComponentRecord } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { clearLocalData } from "./use-local-data"
import { useRefresh } from "./use-oberon"

const selectSharedComponentMap = (components: OberonSharedComponentRecord[]) =>
  new Map(components.map((component) => [component.key, component]))

export function useSharedComponentLibrary() {
  return useQuery(rpc.components.library.queryOptions())
}

export function useSharedComponentMap() {
  return useQuery(rpc.components.library.queryOptions({ select: selectSharedComponentMap }))
}

export function useComponentDocument({
  slug,
  revisionId,
  config,
  mode,
  previewRoot,
}: {
  slug: string
  revisionId?: string
  config: OberonClientConfig
  mode: "edit" | "preview"
  previewRoot?: Config["root"]
}) {
  const document = useQuery(rpc.components.document.queryOptions({ input: { slug, revisionId } }))
  const shared = useQuery(rpc.components.shared.queryOptions())
  const componentKey = document.data?.key
  const componentType = document.data?.type
  const library = shared.data
  const resolvedConfig = useMemo(
    () =>
      library &&
      withSharedComponents(config, library, Render, {
        mode,
        componentKey,
        componentType,
        previewRoot,
      }),
    [config, library, mode, componentKey, componentType, previewRoot],
  )

  return {
    component: document.data,
    config: resolvedConfig,
    isPending: document.isPending || shared.isPending,
    isNotFound: document.isSuccess && !document.data,
  }
}

export function useRevisionHistory(componentKey: string) {
  const query = useQuery(rpc.revisions.list.queryOptions({ input: { componentKey } }))
  return {
    ...query,
    revisions: query.data ?? [],
  }
}

export function useCreateSharedComponent({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void
  onError?: (error: Error) => void
} = {}) {
  const refresh = useRefresh(rpc.components.key())
  return useMutation(
    rpc.components.add.mutationOptions({
      onError,
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useDeleteComponent({ onSuccess }: { onSuccess?: (key: string) => void } = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.pages.key(), rpc.releases.key())
  return useMutation(
    rpc.components.delete.mutationOptions({
      onSuccess: (_, input) => {
        clearLocalData(input.key)
        onSuccess?.(input.key)
        return refresh()
      },
    }),
  )
}

export function useSaveRevision({ onSuccess }: { onSuccess?: () => void } = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key())
  return useMutation(
    rpc.revisions.save.mutationOptions({
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function usePublishComponent({ onSuccess }: { onSuccess?: () => void } = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.pages.key())
  return useMutation(
    rpc.components.publish.mutationOptions({
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useUnpublishComponent({ onSuccess }: { onSuccess?: () => void } = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.pages.key())
  return useMutation(
    rpc.components.unpublish.mutationOptions({
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useRestoreRevision({
  onSuccess,
}: {
  onSuccess?: (saved: { data: Data; revisionId: string }) => void
} = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key())
  return useMutation(
    rpc.revisions.restore.mutationOptions({
      onSuccess: (saved) => {
        onSuccess?.(saved)
        return refresh()
      },
    }),
  )
}
