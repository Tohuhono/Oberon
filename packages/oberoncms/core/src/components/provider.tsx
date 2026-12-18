"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { type LinkComponent } from "@tohuhono/ui/link"
import { Toaster, toast } from "@tohuhono/ui/toast"
import { createContext, useMemo, useState, type PropsWithChildren } from "react"

import type {
  OberonClientContext,
  OberonImageTransform,
  OberonNavigation,
  OberonResponse,
  OberonServerActions,
  OberonClientActions,
  OberonContext,
} from "../lib/dtd"
import { OberonRenderProvider } from "../render.client"

function unwrapServerAction<TProps extends unknown[], TResult>(
  key: keyof OberonServerActions,
  action: (...props: TProps) => OberonResponse<TResult>,
): (...props: TProps) => Promise<TResult> {
  return async (...props) => {
    const response = await action(...props)

    switch (response?.status) {
      case "success": {
        if (response.message) {
          toast({ title: response.message })
        }
        return response.result
      }
      case "error": {
        toast({ variant: "destructive", title: response.message })
        throw new Error(response.message)
      }
      default:
        throw new Error(`${String(key)}: Invalid action response`)
    }
  }
}

function createClientActions(
  serverActions: OberonServerActions,
  queryClient: QueryClient,
): OberonClientActions {
  const signOut = unwrapServerAction("signOut", serverActions.signOut)
  return {
    resolvePath: serverActions.resolvePath,
    addComponent: unwrapServerAction("addComponent", serverActions.addComponent),
    addImage: unwrapServerAction("addImage", serverActions.addImage),
    addUser: unwrapServerAction("addUser", serverActions.addUser),
    deleteComponent: unwrapServerAction("deleteComponent", serverActions.deleteComponent),
    deleteImage: unwrapServerAction("deleteImage", serverActions.deleteImage),
    deleteUser: unwrapServerAction("deleteUser", serverActions.deleteUser),
    can: unwrapServerAction("can", serverActions.can),
    changeRole: unwrapServerAction("changeRole", serverActions.changeRole),
    getAllImages: unwrapServerAction("getAllImages", serverActions.getAllImages),
    listComponents: unwrapServerAction("listComponents", serverActions.listComponents),
    getAllPaths: unwrapServerAction("getAllPaths", serverActions.getAllPaths),
    getAllUsers: unwrapServerAction("getAllUsers", serverActions.getAllUsers),
    getConfig: unwrapServerAction("getConfig", serverActions.getConfig),
    getComponent: unwrapServerAction("getComponent", serverActions.getComponent),
    getRevision: unwrapServerAction("getRevision", serverActions.getRevision),
    listRevisions: unwrapServerAction("listRevisions", serverActions.listRevisions),
    saveRevision: unwrapServerAction("saveRevision", serverActions.saveRevision),
    restoreRevision: unwrapServerAction("restoreRevision", serverActions.restoreRevision),
    renamePage: unwrapServerAction("renamePage", serverActions.renamePage),
    migrateData: unwrapServerAction("migrateData", serverActions.migrateData),
    publishComponent: unwrapServerAction("publishComponent", serverActions.publishComponent),
    unpublishComponent: unwrapServerAction("unpublishComponent", serverActions.unpublishComponent),
    createRelease: unwrapServerAction("createRelease", serverActions.createRelease),
    getRelease: unwrapServerAction("getRelease", serverActions.getRelease),
    listReleases: unwrapServerAction("listReleases", serverActions.listReleases),
    updateRelease: unwrapServerAction("updateRelease", serverActions.updateRelease),
    deleteRelease: unwrapServerAction("deleteRelease", serverActions.deleteRelease),
    publishRelease: unwrapServerAction("publishRelease", serverActions.publishRelease),
    signIn: unwrapServerAction("signIn", serverActions.signIn),
    // Legacy Server Action workaround: clear Query cache on sign-out until signOut migrates to RPC (#453).
    signOut: async (...args) => {
      try {
        return await signOut(...args)
      } finally {
        queryClient.clear()
      }
    },
  }
}

export const OberonClient = createContext<OberonContext | undefined>(undefined)

export const OberonClientProvider = ({
  children,
  imageTransform,
  linkComponent,
  navigate = (href) => window.location.assign(href),
  notFound = () => {
    window.location.assign("/404")
    throw new Error("Oberon route not found")
  },
  refresh = () => window.location.reload(),
  serverActions,
  context,
}: PropsWithChildren<{
  imageTransform?: OberonImageTransform
  linkComponent?: LinkComponent
  serverActions: OberonServerActions
  context: OberonClientContext
}> &
  Partial<OberonNavigation>) => {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  const actions = useMemo(
    () => createClientActions(serverActions, queryClient),
    [queryClient, serverActions],
  )

  const navigation = useMemo(() => ({ navigate, notFound, refresh }), [navigate, notFound, refresh])

  const oberonContext = useMemo(
    () => ({ context, actions, navigation }),
    [context, actions, navigation],
  )

  return (
    <OberonClient.Provider value={oberonContext}>
      <QueryClientProvider client={queryClient}>
        <OberonRenderProvider imageTransform={imageTransform} linkComponent={linkComponent}>
          {children}
          <Toaster />
        </OberonRenderProvider>
      </QueryClientProvider>
    </OberonClient.Provider>
  )
}
