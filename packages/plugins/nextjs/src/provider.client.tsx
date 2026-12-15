"use client"

import { OberonClientProvider } from "@oberoncms/core/provider/client"
import { notFound, useRouter } from "next/navigation"
import { type ComponentProps } from "react"

import { nextRenderProps } from "./render-provider.client"

export function NextOberonClientProvider({
  context,
  ...props
}: ComponentProps<typeof OberonClientProvider>) {
  const router = useRouter()

  return (
    <OberonClientProvider
      context={context}
      {...nextRenderProps}
      navigate={(href) => router.push(href)}
      notFound={notFound}
      refresh={() => router.refresh()}
      {...props}
    />
  )
}
