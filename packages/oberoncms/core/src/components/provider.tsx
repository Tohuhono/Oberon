"use client"
import {
  QueryClient,
  QueryClientProvider,
  HydrationBoundary,
  type DehydratedState,
  useQueryClient,
  useQuery,
} from "@tanstack/react-query"
import { type LinkComponent } from "@tohuhono/ui/link"
import { Toaster } from "@tohuhono/ui/toast"
import { createContext, useMemo, useState, type PropsWithChildren } from "react"

import type {
  OberonClientContext,
  OberonImageTransform,
  OberonNavigation,
  OberonContext,
} from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { OberonRenderProvider } from "../render.client"
import { QueryStatus } from "./query-status"

type PreloadedPages = { userId: string; role: string; cache: DehydratedState }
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
  context,
  state,
}: PropsWithChildren<{
  imageTransform?: OberonImageTransform
  linkComponent?: LinkComponent
  state?: PreloadedPages
  context: OberonClientContext
}> &
  Partial<OberonNavigation>) => {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  const navigation = useMemo(() => ({ navigate, notFound, refresh }), [navigate, notFound, refresh])

  const oberonContext = useMemo(() => ({ context, navigation }), [context, navigation])

  return (
    <OberonClient.Provider value={oberonContext}>
      <QueryClientProvider client={queryClient}>
        <OberonRenderProvider imageTransform={imageTransform} linkComponent={linkComponent}>
          {context.action === "login" ? children : <Session state={state}>{children}</Session>}
          <Toaster />
        </OberonRenderProvider>
      </QueryClientProvider>
    </OberonClient.Provider>
  )
}

export const SessionContext = createContext<
  { userId: string; refresh: () => Promise<void> } | undefined
>(undefined)

function Session({ children, state }: PropsWithChildren<{ state?: PreloadedPages }>) {
  const session = useQuery(rpc.session.current.queryOptions())
  const client = useQueryClient()
  if (!session.data) return <QueryStatus query={session} />
  const { id, role } = session.data
  if (session.error && "status" in session.error && session.error.status === 403)
    return <QueryStatus query={session} />
  return (
    <SessionContext.Provider
      value={{
        userId: id,
        refresh: () => client.invalidateQueries({ queryKey: rpc.session.key() }),
      }}
    >
      <PrivateClient key={JSON.stringify([id, role])}>
        <HydrationBoundary
          state={state?.userId === id && state.role === role ? state.cache : undefined}
        >
          {children}
        </HydrationBoundary>
      </PrivateClient>
    </SessionContext.Provider>
  )
}

function PrivateClient({ children }: PropsWithChildren) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
