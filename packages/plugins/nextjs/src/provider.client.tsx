"use client"

import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "next/navigation"
import { type ComponentProps } from "react"

import { NextRenderProvider } from "./render-provider.client"

export function NextOberonClientProvider({
  context,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()

  return (
    <NextRenderProvider>
      <OberonClientProvider
        context={context}
        navigate={(href) => router.push(href)}
        notFound={notFound}
        refresh={() => router.refresh()}
        {...props}
      />
    </NextRenderProvider>
  )
}
