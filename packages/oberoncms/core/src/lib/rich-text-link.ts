import type { RichtextField } from "@puckeditor/core"

export type RichTextEditor = Parameters<NonNullable<RichtextField["renderMenu"]>>[0]["editor"]

export function normalizePagePaths(rows: Array<{ path: string[] }>) {
  return Array.from(new Set(rows.map(({ path }) => `/${path.filter(Boolean).join("/")}`)))
}

export function filterPagePaths(pages: string[], rawHref: string) {
  const trimmedHref = rawHref.trim()
  const query = trimmedHref.toLowerCase()
  const filteredPages = query
    ? pages.filter((pagePath) => pagePath.toLowerCase().includes(query))
    : pages

  return {
    trimmedHref,
    filteredPages,
    showCustomOption: trimmedHref.length > 0 && !pages.includes(trimmedHref),
  }
}

export function applyEditorLink(
  editor: RichTextEditor,
  { href, openInNewTab }: { href: string; openInNewTab: boolean },
) {
  const nextHref = href.trim()
  if (!editor || !nextHref) {
    return false
  }

  const attrs = openInNewTab
    ? { href: nextHref, target: "_blank", rel: "noopener noreferrer" }
    : { href: nextHref, target: null, rel: null }

  if (editor.isActive("link") || !editor.state.selection.empty) {
    editor.chain().focus().extendMarkRange("link").setLink(attrs).run()
  } else {
    editor
      .chain()
      .focus()
      .insertContent({
        type: "text",
        text: nextHref,
        marks: [{ type: "link", attrs }],
      })
      .run()
  }

  return true
}

export function removeEditorLink(editor: RichTextEditor) {
  if (!editor) {
    return false
  }

  editor.chain().focus().extendMarkRange("link").unsetLink().run()
  return true
}
