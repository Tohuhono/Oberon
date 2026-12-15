"use client"

import { ImageContext } from "@tohuhono/ui/image"
import { LinkContext, type LinkComponent } from "@tohuhono/ui/link"
import { useContext, type PropsWithChildren } from "react"

import type { OberonImageTransform } from "./lib/dtd"

export function OberonRenderProvider({
  children,
  imageTransform,
  linkComponent,
}: PropsWithChildren<{
  imageTransform?: OberonImageTransform
  linkComponent?: LinkComponent
}>) {
  const parentImageTransform = useContext(ImageContext)
  const parentLinkComponent = useContext(LinkContext)

  return (
    <ImageContext value={imageTransform ?? parentImageTransform}>
      <LinkContext value={linkComponent ?? parentLinkComponent}>{children}</LinkContext>
    </ImageContext>
  )
}
