"use client"

import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "@tanstack/react-router"
import { useCallback, type ComponentProps } from "react"

import { TanstackRenderProvider } from "./render-provider.client"

export function TanstackOberonClientProvider({
  context,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()
  const navigate = useCallback((href: string) => router.navigate({ to: href }), [router])
  const handleNotFound = useCallback(() => {
    throw notFound()
  }, [])

  return (
    <TanstackRenderProvider>
      <OberonClientProvider
        context={context}
        navigate={navigate}
        notFound={handleNotFound}
        {...props}
      />
    </TanstackRenderProvider>
  )
}
