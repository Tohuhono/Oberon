import { OberonQueryProvider } from "@oberoncms/core/provider/client"
import type { PropsWithChildren } from "react"

export default function CmsLayout({ children }: PropsWithChildren) {
  return <OberonQueryProvider>{children}</OberonQueryProvider>
}
