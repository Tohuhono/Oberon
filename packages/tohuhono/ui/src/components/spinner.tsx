import { cn } from "@tohuhono/utils"

export const Spinner = ({ className }: { className?: string }) => {
  return (
    <div role="status" className={cn("flex items-center justify-center p-4", className)}>
      <div
        className="
          size-8 animate-spin rounded-full border-4 border-solid border-primary border-t-transparent
        "
      />
      <span className="sr-only">Loading...</span>
    </div>
  )
}
