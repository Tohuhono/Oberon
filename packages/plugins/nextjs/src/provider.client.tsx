"use client"

import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "next/navigation"
import { useCallback, type ComponentProps } from "react"

import { NextRenderProvider } from "./render-provider.client"

export function NextOberonClientProvider({
  context,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()
  const navigate = useCallback((href: string) => router.push(href), [router])

  return (
    <NextRenderProvider>
      <OberonClientProvider context={context} navigate={navigate} notFound={notFound} {...props} />
    </NextRenderProvider>
  )
}
