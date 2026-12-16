import type { Config, FieldTransforms } from "@puckeditor/core"
import { Link } from "@tohuhono/ui/link"
import { isValidElement, type ComponentPropsWithoutRef } from "react"
import { Fragment, jsx, jsxs } from "react/jsx-runtime"
import rehypeParse from "rehype-parse"
import rehypeReact from "rehype-react"
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize"
import { unified } from "unified"

const textAlignPattern = /^text-align:\s*(?:left|center|right|justify);?$/iu

const richTextSanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "u"],
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto", "tel"],
  },
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), ["target", "_blank"], "rel"],
    p: [...(defaultSchema.attributes?.p ?? []), ["style", textAlignPattern]],
    h1: [...(defaultSchema.attributes?.h1 ?? []), ["style", textAlignPattern]],
    h2: [...(defaultSchema.attributes?.h2 ?? []), ["style", textAlignPattern]],
    h3: [...(defaultSchema.attributes?.h3 ?? []), ["style", textAlignPattern]],
    h4: [...(defaultSchema.attributes?.h4 ?? []), ["style", textAlignPattern]],
    h5: [...(defaultSchema.attributes?.h5 ?? []), ["style", textAlignPattern]],
    h6: [...(defaultSchema.attributes?.h6 ?? []), ["style", textAlignPattern]],
  },
}

function RichTextLink({ href, target, rel, children, ...props }: ComponentPropsWithoutRef<"a">) {
  if (!href) {
    return <span {...props}>{children}</span>
  }

  return (
    <Link
      {...props}
      href={href}
      target={target}
      rel={target === "_blank" ? (rel ?? "noopener noreferrer") : rel}
    >
      {children}
    </Link>
  )
}

// Workaround: Puck's richtext field always stores HTML strings and renders them via
// dangerouslySetInnerHTML without custom element hooks. Once Puck supports storing Tiptap JSON,
// this rehype pipeline can be replaced with a lightweight JSON-to-React walker.
// https://github.com/puckeditor/puck/issues/1963
const richTextProcessor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeSanitize, richTextSanitizeSchema)
  .use(rehypeReact, {
    Fragment,
    jsx,
    jsxs,
    components: {
      a: RichTextLink,
    },
  })
  .freeze()

// Default richtext fieldTransform used until Puck supports JSON output / custom React rendering:
// https://github.com/puckeditor/puck/issues/1963
export const oberonFieldTransforms: FieldTransforms<Config> = {
  richtext: ({ value }) => {
    if (isValidElement(value)) {
      return value
    }

    if (typeof value !== "string" || value.length === 0) {
      return null
    }

    if (!/<\/?[a-z][\s\S]*>/iu.test(value)) {
      return <p>{value}</p>
    }

    return richTextProcessor.processSync(value).result
  },
}
