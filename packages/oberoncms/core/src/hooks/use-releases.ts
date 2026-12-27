import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "@tohuhono/ui/toast"

import type { OberonRelease } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { useRefresh } from "./use-oberon"

const selectOpenReleases = (releases: OberonRelease[]) =>
  releases.filter((release) => release.status === "open")

const selectGroupedReleases = (releases: OberonRelease[]) => ({
  open: releases.filter((release) => release.status === "open"),
  published: releases.filter((release) => release.status === "published"),
})

export function useOpenReleases({ enabled = true }: { enabled?: boolean } = {}) {
  const query = useQuery(rpc.releases.list.queryOptions({ enabled, select: selectOpenReleases }))
  return {
    ...query,
    releases: query.data ?? [],
  }
}

export function useReleases() {
  const query = useQuery(rpc.releases.list.queryOptions({ select: selectGroupedReleases }))
  return {
    ...query,
    openReleases: query.data?.open ?? [],
    publishedReleases: query.data?.published ?? [],
  }
}

export function useCreateRelease({
  onSuccess,
  onError,
}: {
  onSuccess?: () => void
  onError?: (error: Error) => void
} = {}) {
  const refresh = useRefresh(rpc.releases.key())
  return useMutation(
    rpc.releases.create.mutationOptions({
      onError,
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useStageRelease({ onSuccess }: { onSuccess?: () => void } = {}) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.releases.key())
  return useMutation(
    rpc.releases.stage.mutationOptions({
      onSuccess: () => {
        onSuccess?.()
        return refresh()
      },
    }),
  )
}

export function useReleaseMutations(releaseTitle: string) {
  const refresh = useRefresh(rpc.releases.key())
  const refreshPublished = useRefresh(
    rpc.releases.key(),
    rpc.pages.key(),
    rpc.components.key(),
    rpc.revisions.key(),
  )
  const unstage = useMutation(rpc.releases.unstage.mutationOptions({ onSuccess: refresh }))
  const publish = useMutation(
    rpc.releases.publish.mutationOptions({
      onSuccess: () => {
        toast({ title: "Successfully published release " + releaseTitle })
        return refreshPublished()
      },
    }),
  )
  const remove = useMutation(rpc.releases.delete.mutationOptions({ onSuccess: refresh }))

  return { unstage, publish, remove }
}
