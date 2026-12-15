"use client"

import { OberonRenderProvider } from "@oberoncms/core/render/client"
import NextLink from "next/link"
import type { PropsWithChildren } from "react"

export function NextRenderProvider({ children }: PropsWithChildren) {
  return (
    <OberonRenderProvider imageTransform={{ cdn: "nextjs" }} linkComponent={NextLink}>
      {children}
    </OberonRenderProvider>
  )
}
