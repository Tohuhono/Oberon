import type { Config, FieldTransforms } from "@puckeditor/core"
import type { Extensions, JSONContent } from "@tiptap/core"
import TextAlign from "@tiptap/extension-text-align"
import StarterKit from "@tiptap/starter-kit"
import { renderToReactElement } from "@tiptap/static-renderer/pm/react"
import { Link } from "@tohuhono/ui/link"
import { isValidElement, type ReactNode } from "react"

const safeHrefPattern = /^(\/(?!\/)|\.{1,2}\/|#|https?:|mailto:|tel:)/iu

function isRichTextDoc(value: unknown): value is JSONContent {
  return typeof value === "object" && value !== null && "type" in value && value.type === "doc"
}

function getExtensions(
  field: Parameters<NonNullable<FieldTransforms<Config>["richtext"]>>[0]["field"],
): Extensions {
  if (field.type !== "richtext" || !("options" in field || "tiptap" in field)) {
    return [StarterKit, TextAlign.configure({ types: ["heading", "paragraph"] })]
  }
  const { textAlign, ...starterKitOptions } = field.options ?? {}
  return [
    StarterKit.configure(starterKitOptions),
    ...(textAlign === false
      ? []
      : [TextAlign.configure({ types: ["heading", "paragraph"], ...textAlign })]),
    ...(field.tiptap?.extensions ?? []),
  ]
}

function renderLinkMark({
  mark,
  children,
}: {
  mark: { attrs: Record<string, unknown> }
  children?: ReactNode
}) {
  const href = typeof mark.attrs.href === "string" ? mark.attrs.href.trim() : ""
  const target = mark.attrs.target === "_blank" ? "_blank" : undefined
  const rel = typeof mark.attrs.rel === "string" ? mark.attrs.rel : undefined

  if (!safeHrefPattern.test(href)) {
    return <span>{children}</span>
  }

  return (
    <Link
      href={href}
      target={target}
      rel={target === "_blank" ? (rel ?? "noopener noreferrer") : rel}
    >
      {children}
    </Link>
  )
}

// Renders Tiptap JSON stored via Puck's opt-in `tiptap: { output: "json" }` patch:
// https://github.com/puckeditor/puck/issues/1963
export const oberonFieldTransforms: FieldTransforms<Config> = {
  richtext: ({ value, field }) => {
    if (isValidElement(value)) {
      return value
    }
    if (isRichTextDoc(value)) {
      return renderToReactElement({
        content: value,
        extensions: getExtensions(field),
        options: { markMapping: { link: renderLinkMark } },
      })
    }
    return typeof value === "string" && value.length > 0 ? <p>{value}</p> : null
  },
}

export function mergeFieldTransforms(
  ...groups: Array<FieldTransforms<Config> | undefined>
): FieldTransforms<Config> {
  const entries = new Map<string, FieldTransforms<Config>[string]>(
    Object.entries(oberonFieldTransforms),
  )
  for (const group of groups) {
    for (const [key, fn] of Object.entries(group ?? {})) {
      if (fn === undefined) {
        entries.delete(key)
      } else {
        entries.set(key, fn)
      }
    }
  }
  return Object.fromEntries(entries)
}
