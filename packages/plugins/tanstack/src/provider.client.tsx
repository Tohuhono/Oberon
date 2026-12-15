"use client"

import type { OberonServerActions } from "@oberoncms/core"
import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "@tanstack/react-router"
import { useMemo, type ComponentProps } from "react"

import { TanstackRenderProvider } from "./render-provider.client"

function useInvalidatingServerActions(serverActions: OberonServerActions) {
  const router = useRouter()

  return useMemo(() => {
    const invalidateAfter =
      <TProps extends unknown[], TResult>(action: (...props: TProps) => Promise<TResult>) =>
      async (...props: TProps) => {
        const response = await action(...props)
        await router.invalidate({ sync: true })
        return response
      }
    return {
      ...serverActions,
      addImage: invalidateAfter(serverActions.addImage),
      addComponent: invalidateAfter(serverActions.addComponent),
      addUser: invalidateAfter(serverActions.addUser),
      changeRole: invalidateAfter(serverActions.changeRole),
      deleteImage: invalidateAfter(serverActions.deleteImage),
      deleteComponent: invalidateAfter(serverActions.deleteComponent),
      deleteUser: invalidateAfter(serverActions.deleteUser),
      publishComponent: invalidateAfter(serverActions.publishComponent),
      unpublishComponent: invalidateAfter(serverActions.unpublishComponent),
      saveRevision: invalidateAfter(serverActions.saveRevision),
      restoreRevision: invalidateAfter(serverActions.restoreRevision),
      renamePage: invalidateAfter(serverActions.renamePage),
      createRelease: invalidateAfter(serverActions.createRelease),
      updateRelease: invalidateAfter(serverActions.updateRelease),
      deleteRelease: invalidateAfter(serverActions.deleteRelease),
      publishRelease: invalidateAfter(serverActions.publishRelease),
    } satisfies OberonServerActions
  }, [serverActions, router])
}

export function TanstackOberonClientProvider({
  context,
  serverActions,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()
  const invalidatingServerActions = useInvalidatingServerActions(serverActions)

  return (
    <TanstackRenderProvider>
      <OberonClientProvider
        context={context}
        serverActions={invalidatingServerActions}
        navigate={(href) => router.navigate({ to: href })}
        notFound={() => {
          throw notFound()
        }}
        refresh={() => router.invalidate({ sync: true })}
        {...props}
      />
    </TanstackRenderProvider>
  )
}
