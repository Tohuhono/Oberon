"use client"
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientContext,
  QueryClientProvider,
} from "@tanstack/react-query"
import { type LinkComponent } from "@tohuhono/ui/link"
import { toast, Toaster } from "@tohuhono/ui/toast"
import { createContext, useContext, useMemo, useState, type PropsWithChildren } from "react"

import type {
  OberonClientContext,
  OberonImageTransform,
  OberonNavigation,
  OberonContext,
} from "../lib/dtd"
import { OberonRenderProvider } from "../render.client"

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      inlineError?: boolean
    }
  }
}

export const OberonClient = createContext<OberonContext | undefined>(undefined)

function createOberonQueryClient() {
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
        toast({ variant: "destructive", title: error.message || "Could not load data." })
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.options.onError || mutation.options.meta?.inlineError) return
        toast({ variant: "destructive", title: error.message || "Action failed." })
      },
    }),
    defaultOptions: { queries: { retry: false } },
  })
  return client
}

export const OberonQueryProvider = ({ children }: PropsWithChildren) => {
  const [queryClient] = useState(createOberonQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  )
}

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
  const existingQueryClient = useContext(QueryClientContext)
  const navigation = useMemo(() => ({ navigate, notFound }), [navigate, notFound])
  const oberonContext = useMemo(() => ({ context, navigation }), [context, navigation])

  const content = (
    <OberonClient.Provider value={oberonContext}>
      <OberonRenderProvider imageTransform={imageTransform} linkComponent={linkComponent}>
        {children}
      </OberonRenderProvider>
    </OberonClient.Provider>
  )

  return existingQueryClient ? content : <OberonQueryProvider>{content}</OberonQueryProvider>
}
