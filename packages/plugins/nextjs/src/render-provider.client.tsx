"use client"

import { OberonRenderProvider } from "@oberoncms/core/render/client"
import NextLink from "next/link"
import type { PropsWithChildren } from "react"

const nextImageTransform = { cdn: "nextjs" as const }

export function NextRenderProvider({ children }: PropsWithChildren) {
  return (
    <OberonRenderProvider imageTransform={nextImageTransform} linkComponent={NextLink}>
      {children}
    </OberonRenderProvider>
  )
}
