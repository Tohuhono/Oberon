"use client"

import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "@tanstack/react-router"
import type { ComponentProps } from "react"

import { TanstackRenderProvider } from "./render-provider.client"

export function TanstackOberonClientProvider({
  context,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()

  return (
    <TanstackRenderProvider>
      <OberonClientProvider
        context={context}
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
