"use client"

import { OberonRenderProvider } from "@oberoncms/core/render/client"
import { Link } from "@tanstack/react-router"
import type { LinkComponent } from "@tohuhono/ui/link"
import type { PropsWithChildren } from "react"

export const TohuhonoLink: LinkComponent = ({ href, ...props }) => <Link to={href} {...props} />

export function TanstackRenderProvider({ children }: PropsWithChildren) {
  return <OberonRenderProvider linkComponent={TohuhonoLink}>{children}</OberonRenderProvider>
}
