import { tailwindClassField, type OberonComponent } from "@oberoncms/core"
import { cn } from "@tohuhono/utils"

export const Container = {
  fields: {
    className: tailwindClassField(),
    content: {
      type: "slot",
    },
  },
  render: ({ className, content: Content }) => {
    return (
      <div className={cn("flex w-full justify-center p-2", className)}>
        <Content />
      </div>
    )
  },
} satisfies OberonComponent
