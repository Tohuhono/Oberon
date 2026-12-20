"use client"
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { type LinkComponent } from "@tohuhono/ui/link"
import { Toaster } from "@tohuhono/ui/toast"
import { createContext, useMemo, useState, type PropsWithChildren } from "react"

import type {
  OberonClientContext,
  OberonImageTransform,
  OberonNavigation,
  OberonContext,
} from "../lib/dtd"
import { OberonRenderProvider } from "../render.client"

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
  context,
}: PropsWithChildren<{
  imageTransform?: OberonImageTransform
  linkComponent?: LinkComponent
  context: OberonClientContext
}> &
  Partial<OberonNavigation>) => {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      queryCache: new QueryCache({
        onError: (error, failedQuery) => {
          if ("status" in error && error.status === 403) {
            client.removeQueries({
              predicate: (query) => query !== failedQuery && !query.isActive(),
            })
            void client.resetQueries({
              predicate: (query) =>
                query !== failedQuery && query.isActive() && query.state.status !== "error",
            })
          }
        },
      }),
      defaultOptions: { queries: { retry: false } },
    })
    return client
  })
  const navigation = useMemo(() => ({ navigate, notFound }), [navigate, notFound])

  const oberonContext = useMemo(() => ({ context, navigation }), [context, navigation])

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
