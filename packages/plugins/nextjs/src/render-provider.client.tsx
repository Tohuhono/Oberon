"use client"

import { OberonRenderProvider } from "@oberoncms/core/render/client"
import NextLink from "next/link"
import type { PropsWithChildren } from "react"

export const nextRenderProps = {
  imageTransform: { cdn: "nextjs" as const },
  linkComponent: NextLink,
}

export function NextRenderProvider({ children }: PropsWithChildren) {
  return <OberonRenderProvider {...nextRenderProps}>{children}</OberonRenderProvider>
}
