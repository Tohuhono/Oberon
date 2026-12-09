import { defineOberonComponent, tailwindClassField } from "@oberoncms/core"
import { Prose as ProseUI } from "@tohuhono/ui/prose"

export const Prose = defineOberonComponent({
  fields: {
    className: tailwindClassField(),
    content: {
      type: "slot",
    },
  },
  render: ({ className, content: Content }) => {
    return (
      <ProseUI className={className}>
        <Content />
      </ProseUI>
    )
  },
})
