"use client"

import { ImageContext } from "@tohuhono/ui/image"
import { LinkContext, type LinkComponent } from "@tohuhono/ui/link"
import type { PropsWithChildren } from "react"

import type { OberonImageTransform } from "./lib/dtd"

export function OberonRenderProvider({
  children,
  imageTransform,
  linkComponent,
}: PropsWithChildren<{
  imageTransform?: OberonImageTransform
  linkComponent?: LinkComponent
}>) {
  let content = children

  if (linkComponent) {
    content = <LinkContext.Provider value={linkComponent}>{content}</LinkContext.Provider>
  }

  if (imageTransform) {
    content = <ImageContext.Provider value={imageTransform}>{content}</ImageContext.Provider>
  }

  return content
}
