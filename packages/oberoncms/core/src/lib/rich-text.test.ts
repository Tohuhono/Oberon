import { describe, expect, fromPartial, it, vi } from "@dev/vitest"
import type { Data } from "@puckeditor/core"
import { LinkContext, type LinkComponent } from "@tohuhono/ui/link"
import { createElement, type ReactNode } from "react"
import { renderToReadableStream } from "react-dom/server"

import { Preview } from "../components/preview"
import { withSharedComponents } from "../components/shared-components/render"
import * as coreExports from "../index"
import { Render } from "../render"
import type { OberonClientConfig, OberonEditorComponent, SharedComponentLibrary } from "./dtd"
import { oberonRichText } from "./rich-text-field"
import {
  applyEditorLink,
  filterPagePaths,
  normalizePagePaths,
  removeEditorLink,
  type RichTextEditor,
} from "./rich-text-link"
import { mergeFieldTransforms, oberonFieldTransforms } from "./rich-text-render"

const CustomLink: LinkComponent = ({ href, children, ...props }) =>
  createElement("a", { ...props, href, "data-oberon-link": "true" }, children)

async function renderHtml(node: ReactNode) {
  return new Response(await renderToReadableStream(node)).text()
}

function createEditorStub({
  activeLink = false,
  selectionEmpty = false,
}: {
  activeLink?: boolean
  selectionEmpty?: boolean
} = {}) {
  let appliedLink: Record<string, unknown> | null = null
  let insertedContent: unknown = null
  let linkRemoved = false
  const run = vi.fn(() => true)
  const setLink = vi.fn((attrs: Record<string, unknown>) => {
    appliedLink = attrs
    return { run }
  })
  const unsetLink = vi.fn(() => {
    linkRemoved = true
    return { run }
  })
  const insertContent = vi.fn((content: unknown) => {
    insertedContent = content
    return { run }
  })
  const extendMarkRange = vi.fn(() => ({ setLink, unsetLink }))
  const focus = vi.fn(() => ({ extendMarkRange, insertContent }))
  const chain = vi.fn(() => ({ focus }))

  const editor = fromPartial<NonNullable<RichTextEditor>>({
    isActive: (name: string) => name === "link" && activeLink,
    state: { selection: { empty: selectionEmpty } },
    chain,
  })

  return {
    editor,
    getAppliedLink: () => appliedLink,
    getInsertedContent: () => insertedContent,
    wasLinkRemoved: () => linkRemoved,
  }
}

describe("oberonRichText field helper", { tags: ["ai", "issue-448"] }, () => {
  it("configures inline editing, horizontalRule disabled, openOnClick false, and both menus", () => {
    const field = oberonRichText()

    expect(field.type).toBe("richtext")
    expect(field.contentEditable).toBe(true)
    expect(field.tiptap).toEqual({ output: "json" })
    expect(field.options).toEqual({
      horizontalRule: false,
      link: {
        openOnClick: false,
        HTMLAttributes: {
          target: null,
          rel: null,
        },
      },
    })
    expect(typeof field.renderMenu).toBe("function")
    expect(typeof field.renderInlineMenu).toBe("function")
    expect("Link" in coreExports).toBe(false)
  })

  it("allows overriding field properties, options, and menus per component", () => {
    const customMenu = () => null
    const field = oberonRichText({
      label: "Body copy",
      contentEditable: false,
      options: {
        horizontalRule: {},
        bold: false,
        link: {
          openOnClick: true,
        },
      },
      renderMenu: customMenu,
    })

    expect(field.label).toBe("Body copy")
    expect(field.contentEditable).toBe(false)
    expect(field.options?.horizontalRule).toEqual({})
    expect(field.options?.bold).toBe(false)
    expect(field.options?.link).toEqual({
      openOnClick: true,
      HTMLAttributes: {
        target: null,
        rel: null,
      },
    })
    expect(field.renderMenu).toBe(customMenu)
  })

  it("preserves options.link = false when links are disabled", () => {
    const field = oberonRichText({
      options: {
        link: false,
      },
    })

    expect(field.options?.link).toBe(false)
  })
})

describe("rich text link picker behavior", { tags: ["ai", "issue-448"] }, () => {
  it("normalizes getAllPaths rows to slash-prefixed unique paths", () => {
    expect(
      normalizePagePaths([
        { path: [""] },
        { path: [] },
        { path: ["about"] },
        { path: ["blog", "post"] },
        { path: ["about"] },
      ]),
    ).toEqual(["/", "/about", "/blog/post"])
  })

  it("filters Oberon Pages while allowing freeform internal, external, mailto, tel, and anchor links", () => {
    const pages = ["/", "/about", "/blog/post"]

    expect(filterPagePaths(pages, "blog")).toEqual({
      trimmedHref: "blog",
      filteredPages: ["/blog/post"],
      showCustomOption: true,
    })

    expect(filterPagePaths(pages, "/about")).toEqual({
      trimmedHref: "/about",
      filteredPages: ["/about"],
      showCustomOption: false,
    })

    for (const freeform of [
      "/pricing",
      "https://example.com/docs",
      "mailto:hello@example.com",
      "tel:+15551234567",
      "#section-1",
    ]) {
      expect(filterPagePaths(pages, `  ${freeform}  `)).toEqual({
        trimmedHref: freeform,
        filteredPages: [],
        showCustomOption: true,
      })
    }
  })

  it("applies links to selected text with optional new-tab attributes", () => {
    const sameTab = createEditorStub({ selectionEmpty: false })
    expect(applyEditorLink(sameTab.editor, { href: " /pricing ", openInNewTab: false })).toBe(true)
    expect(sameTab.getAppliedLink()).toEqual({
      href: "/pricing",
      target: null,
      rel: null,
    })

    const newTab = createEditorStub({ selectionEmpty: false })
    expect(
      applyEditorLink(newTab.editor, { href: "https://example.com", openInNewTab: true }),
    ).toBe(true)
    expect(newTab.getAppliedLink()).toEqual({
      href: "https://example.com",
      target: "_blank",
      rel: "noopener noreferrer",
    })
  })

  it("inserts linked text when selection is empty and not inside a link", () => {
    const empty = createEditorStub({ activeLink: false, selectionEmpty: true })
    expect(applyEditorLink(empty.editor, { href: "/blog/post", openInNewTab: false })).toBe(true)
    expect(empty.getInsertedContent()).toEqual({
      type: "text",
      text: "/blog/post",
      marks: [
        {
          type: "link",
          attrs: { href: "/blog/post", target: null, rel: null },
        },
      ],
    })
  })

  it("updates and removes an active link even with a collapsed cursor", () => {
    const active = createEditorStub({ activeLink: true, selectionEmpty: true })
    expect(
      applyEditorLink(active.editor, { href: "mailto:hi@example.com", openInNewTab: false }),
    ).toBe(true)
    expect(active.getAppliedLink()).toEqual({
      href: "mailto:hi@example.com",
      target: null,
      rel: null,
    })

    expect(removeEditorLink(active.editor)).toBe(true)
    expect(active.wasLinkRemoved()).toBe(true)
  })
})

describe(
  "fieldTransforms.richtext Tiptap JSON rendering and Link mapping",
  { tags: ["ai", "issue-448"] },
  () => {
    const transform = (value: unknown) =>
      oberonFieldTransforms.richtext?.({
        value,
        propName: "text",
        propPath: "text",
        field: oberonRichText(),
        isReadOnly: false,
        componentId: "text-1",
      })

    it("maps Tiptap JSON rich-text links through @tohuhono/ui/link without .rich-text wrapper divs", async () => {
      const rendered = transform({
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "Heading" }],
          },
          {
            type: "paragraph",
            attrs: { textAlign: "center" },
            content: [
              { type: "text", text: "Visit " },
              {
                type: "text",
                text: "About",
                marks: [{ type: "link", attrs: { href: "/about" } }],
              },
              { type: "text", text: ", " },
              {
                type: "text",
                text: "Docs",
                marks: [{ type: "link", attrs: { href: "https://example.com", target: "_blank" } }],
              },
              { type: "text", text: ", " },
              {
                type: "text",
                text: "Email",
                marks: [{ type: "link", attrs: { href: "mailto:hi@example.com" } }],
              },
              { type: "text", text: ", " },
              {
                type: "text",
                text: "Call",
                marks: [{ type: "link", attrs: { href: "tel:+15551234567" } }],
              },
              { type: "text", text: ", or " },
              {
                type: "text",
                text: "Top",
                marks: [{ type: "link", attrs: { href: "#top" } }],
              },
              { type: "text", text: " with " },
              {
                type: "text",
                text: "underline",
                marks: [{ type: "underline" }],
              },
              { type: "text", text: "." },
            ],
          },
        ],
      })
      const html = await renderHtml(createElement(LinkContext, { value: CustomLink }, rendered))

      expect(html).not.toContain("rich-text")
      expect(html).toContain("<h2>Heading</h2>")
      expect(html).toContain('style="text-align:center"')
      expect(html).toContain("<u>underline</u>")
      expect(html).toContain('href="/about" data-oberon-link="true">About</a>')
      expect(html).toContain(
        'target="_blank" rel="noopener noreferrer" href="https://example.com" data-oberon-link="true">Docs</a>',
      )
      expect(html).toContain('href="mailto:hi@example.com" data-oberon-link="true">Email</a>')
      expect(html).toContain('href="tel:+15551234567" data-oberon-link="true">Call</a>')
      expect(html).toContain('href="#top" data-oberon-link="true">Top</a>')
    })

    it("neutralizes unsafe link protocols in Tiptap JSON", async () => {
      const rendered = transform({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Safe " },
              {
                type: "text",
                text: "Bad link",
                marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
              },
              {
                type: "text",
                text: "Protocol-relative",
                marks: [{ type: "link", attrs: { href: "//evil.example" } }],
              },
            ],
          },
        ],
      })
      const html = await renderHtml(createElement(LinkContext, { value: CustomLink }, rendered))

      expect(html).toContain("Safe")
      expect(html).toContain("<span>Bad link</span>")
      expect(html).toContain("<span>Protocol-relative</span>")
      expect(html).not.toContain("javascript:")
      expect(html).not.toContain("evil.example")
    })

    it("normalizes plain text values and preserves already-rendered React elements", async () => {
      const plainHtml = await renderHtml(transform("Welcome to OberonCMS"))
      expect(plainHtml).toBe("<p>Welcome to OberonCMS</p>")

      expect(transform("")).toBeNull()
      expect(transform(undefined)).toBeNull()

      const existingElement = createElement("p", null, "Already rendered")
      expect(transform(existingElement)).toBe(existingElement)
    })

    it("drops richtext transform when opted out with richtext: undefined", () => {
      const merged = mergeFieldTransforms({ richtext: undefined })
      expect("richtext" in merged).toBe(false)
    })
  },
)

describe(
  "Oberon Render, Preview, and SharedComponentInstance richtext integration",
  { tags: ["ai", "issue-448"] },
  () => {
    const richTextConfig = fromPartial<OberonClientConfig>({
      version: 1,
      components: {
        Text: {
          fields: {
            text: oberonRichText(),
          },
          render: ({ text }: { text: ReactNode }) =>
            createElement("div", { className: "prose" }, text),
        },
      },
    })

    const linkProvider = ({ children }: { children?: ReactNode }) =>
      createElement(LinkContext, { value: CustomLink }, children)

    const linkDoc = (href: string, label: string) => ({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: label, marks: [{ type: "link", attrs: { href } }] }],
        },
      ],
    })

    it("renders rich-text links through @tohuhono/ui/link in published Render and SharedComponentInstance", async () => {
      const sharedComponents: SharedComponentLibrary = {
        "/_shared/cta": {
          root: {
            props: {
              title: "CTA",
              exposures: [{ key: "text__body", nodeId: "cta-body", prop: "text", label: "Body" }],
            },
          },
          content: [
            {
              type: "Text",
              props: { id: "cta-static", text: linkDoc("/contact", "Contact") },
            },
            {
              type: "Text",
              props: { id: "cta-body", text: "Default CTA copy" },
            },
          ],
        },
      }
      const data: Data = {
        root: {},
        content: [
          { type: "Text", props: { id: "page-text", text: linkDoc("/about", "About") } },
          { type: "Text", props: { id: "plain-text", text: "Legacy plain text" } },
          {
            type: "/_shared/cta",
            props: {
              id: "cta-instance",
              text__body: linkDoc("/pricing", "Pricing"),
            },
          },
        ],
      }

      const html = await renderHtml(
        await Render({
          config: richTextConfig,
          data,
          sharedComponents,
          providers: [linkProvider],
        }),
      )

      expect(html).toContain('href="/about" data-oberon-link="true">About</a>')
      expect(html).toContain("<p>Legacy plain text</p>")
      expect(html).toContain('href="/contact" data-oberon-link="true">Contact</a>')
      expect(html).toContain('href="/pricing" data-oberon-link="true">Pricing</a>')
      expect(html).not.toContain("rich-text")
    })

    it("renders rich-text links through @tohuhono/ui/link in CMS Preview", async () => {
      const component = fromPartial<OberonEditorComponent>({
        key: "/preview-page",
        type: "page",
        revisionId: "rev-1",
        latestRevisionId: "rev-1",
        data: {
          root: {},
          content: [
            {
              type: "Text",
              props: { id: "preview-text", text: linkDoc("/docs", "Docs") },
            },
          ],
        },
      })
      const previewConfig = withSharedComponents(richTextConfig, {}, () => null, {
        mode: "preview",
        componentType: "page",
      })

      const html = await renderHtml(
        createElement(
          LinkContext,
          { value: CustomLink },
          createElement(Preview, { component, config: previewConfig }),
        ),
      )

      expect(html).toContain('href="/docs" data-oberon-link="true">Docs</a>')
      expect(html).not.toContain("rich-text")
    })

    it("allows overriding fieldTransforms via OberonClientConfig across Render, Preview, and SharedComponentInstance", async () => {
      const customConfig: OberonClientConfig = {
        ...richTextConfig,
        fieldTransforms: {
          richtext: ({ value }) =>
            createElement("span", { "data-custom-richtext": "true" }, String(value)),
        },
      }
      const sharedComponents: SharedComponentLibrary = {
        "/_shared/cta": {
          root: { props: { title: "CTA" } },
          content: [{ type: "Text", props: { id: "cta-text", text: "Shared text" } }],
        },
      }
      const data: Data = {
        root: {},
        content: [
          { type: "Text", props: { id: "page-text", text: "Page text" } },
          { type: "/_shared/cta", props: { id: "cta-instance" } },
        ],
      }

      const renderedHtml = await renderHtml(
        await Render({
          config: customConfig,
          data,
          sharedComponents,
        }),
      )
      expect(renderedHtml).toContain('<span data-custom-richtext="true">Page text</span>')
      expect(renderedHtml).toContain('<span data-custom-richtext="true">Shared text</span>')

      const previewComponent = fromPartial<OberonEditorComponent>({
        key: "/preview-custom",
        type: "page",
        revisionId: "rev-1",
        latestRevisionId: "rev-1",
        data: {
          root: {},
          content: [{ type: "Text", props: { id: "preview-text", text: "Preview text" } }],
        },
      })
      const previewConfig = withSharedComponents(customConfig, {}, () => null, {
        mode: "preview",
        componentType: "page",
      })
      const previewHtml = await renderHtml(
        createElement(Preview, { component: previewComponent, config: previewConfig }),
      )
      expect(previewHtml).toContain('<span data-custom-richtext="true">Preview text</span>')
    })

    it("renders OberonRichTextMenu without throwing when outside OberonClientProvider", async () => {
      const field = oberonRichText()
      const editorStub = fromPartial<NonNullable<RichTextEditor>>({
        isActive: () => false,
      })
      const menuElement = field.renderMenu?.({
        children: createElement("span", null, "Controls"),
        editor: editorStub,
        editorState: null,
        readOnly: false,
      })

      const html = await renderHtml(menuElement)
      expect(html).toContain("Controls")
      expect(html).toContain("Add link")
    })
  },
)
