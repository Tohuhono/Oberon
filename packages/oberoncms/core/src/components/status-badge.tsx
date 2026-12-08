import { cn } from "@tohuhono/utils"
import type { PropsWithChildren } from "react"

export function StatusBadge({
  children,
  className,
}: PropsWithChildren<{
  className?: string
}>) {
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-xs", className)}>{children}</span>
  )
}
