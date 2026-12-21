"use client"

import { registerOverlayPortal, RichTextMenu, type RichtextField } from "@puckeditor/core"
import { Link2Icon, LinkBreak2Icon } from "@radix-ui/react-icons"
import { useQuery, type UseQueryResult } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@tohuhono/ui/command"
import { Label } from "@tohuhono/ui/label"
import { Popover, PopoverContent } from "@tohuhono/ui/popover"
import { Switch } from "@tohuhono/ui/switch"
import { type ComponentProps, useContext, useEffect, useId, useRef, useState } from "react"

import { OberonClient } from "../components/provider"
import {
  applyEditorLink,
  filterPagePaths,
  normalizePagePaths,
  removeEditorLink,
  type RichTextEditor,
} from "./rich-text-link"
import { rpc } from "./rpc-client"

function registerOverlayPortalRef(element: HTMLDivElement | null) {
  return element ? registerOverlayPortal(element, { disableDrag: true }) : undefined
}

function useSidebarTextboxLabel() {
  const menuRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    // Puck's sidebar FieldLabel uses el="div" without wiring aria-label to TipTap's textbox.
    // https://github.com/puckeditor/puck
    const fieldContainer = menuRef.current?.closest('[class*="Input_"]')
    const labelText = fieldContainer?.querySelector('[class*="Input-label"]')?.textContent?.trim()
    const textbox = fieldContainer?.querySelector('[role="textbox"]')
    if (
      labelText &&
      textbox &&
      !textbox.hasAttribute("aria-label") &&
      !textbox.hasAttribute("aria-labelledby")
    ) {
      textbox.setAttribute("aria-label", labelText)
    }
  }, [])

  return menuRef
}

function OberonLinkForm(props: ComponentProps<typeof RichTextLinkForm>) {
  const pageLookup = useQuery(rpc.pages.paths.queryOptions({ select: normalizePagePaths }))
  return <RichTextLinkForm {...props} pageLookup={pageLookup} />
}

function RichTextLinkForm({
  editor,
  isLinkActive,
  onClose,
  pageLookup,
}: {
  pageLookup?: UseQueryResult<string[]>
  editor: NonNullable<RichTextEditor>
  isLinkActive: boolean
  onClose: () => void
}) {
  const newTabId = useId()
  const { data: pages = [], isLoading: loading, error } = pageLookup ?? {}
  const [href, setHref] = useState(() => {
    const attrs = editor.getAttributes("link")
    return typeof attrs.href === "string" ? attrs.href : ""
  })
  const [openInNewTab, setOpenInNewTab] = useState(
    () => editor.getAttributes("link").target === "_blank",
  )

  const { trimmedHref, filteredPages, showCustomOption } = filterPagePaths(pages, href)

  const handleApply = (rawHref: string) => {
    if (applyEditorLink(editor, { href: rawHref, openInNewTab })) {
      onClose()
    }
  }

  const handleRemove = () => {
    if (removeEditorLink(editor)) {
      onClose()
    }
  }

  return (
    <>
      <Command shouldFilter={false}>
        <CommandInput
          value={href}
          onValueChange={setHref}
          placeholder={pageLookup ? "Search pages or enter URL..." : "Enter URL..."}
          aria-label="Link URL"
        />
        <CommandList>
          {loading && (
            <div className="px-3 py-2 text-xs text-muted-foreground">Loading pages...</div>
          )}
          {error && (
            <p role="alert" className="px-3 py-2 text-xs text-destructive">
              Could not load pages.
            </p>
          )}
          {showCustomOption && (
            <CommandGroup heading="Custom link">
              <CommandItem
                value={`custom:${trimmedHref}`}
                onSelect={() => handleApply(trimmedHref)}
              >
                Use &ldquo;{trimmedHref}&rdquo;
              </CommandItem>
            </CommandGroup>
          )}
          {filteredPages.length > 0 && (
            <CommandGroup heading="Pages">
              {filteredPages.map((pagePath) => (
                <CommandItem key={pagePath} value={pagePath} onSelect={() => handleApply(pagePath)}>
                  {pagePath}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {!loading && !error && !showCustomOption && filteredPages.length === 0 && (
            <CommandEmpty>
              {pageLookup ? "No matching pages. Type any path or URL." : "Type any path or URL."}
            </CommandEmpty>
          )}
        </CommandList>
      </Command>
      <div className="flex flex-col gap-3 border-t p-3">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={newTabId} className="text-xs font-normal">
            Open in new tab
          </Label>
          <Switch id={newTabId} checked={openInNewTab} onCheckedChange={setOpenInNewTab} />
        </div>
        <div className="flex items-center justify-between gap-2">
          {isLinkActive ? (
            <Button type="button" variant="outline" size="sm" onClick={handleRemove}>
              <LinkBreak2Icon className="mr-1 size-3.5" />
              Remove
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" size="sm" disabled={!trimmedHref} onClick={() => handleApply(href)}>
            Apply
          </Button>
        </div>
      </div>
    </>
  )
}

function RichTextLinkControl({ editor, readOnly }: { editor: RichTextEditor; readOnly: boolean }) {
  const LinkForm = useContext(OberonClient) ? OberonLinkForm : RichTextLinkForm
  const anchorRef = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const isLinkActive = Boolean(editor?.isActive("link"))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span ref={anchorRef}>
        <RichTextMenu.Control
          icon={<Link2Icon />}
          title={isLinkActive ? "Edit link" : "Add link"}
          active={isLinkActive || open}
          disabled={readOnly || !editor}
          onClick={(event) => {
            event.stopPropagation()
            setOpen((prev) => !prev)
          }}
        />
      </span>
      <PopoverContent
        ref={registerOverlayPortalRef}
        anchor={anchorRef}
        align="start"
        data-puck-rte-menu="true"
        className="w-80 p-0"
      >
        {open && editor && (
          <LinkForm editor={editor} isLinkActive={isLinkActive} onClose={() => setOpen(false)} />
        )}
      </PopoverContent>
    </Popover>
  )
}

export function OberonRichTextMenu({
  children,
  editor,
  editorState,
  readOnly,
  showLinkControl = true,
}: Parameters<NonNullable<RichtextField["renderMenu"]>>[0] & {
  showLinkControl?: boolean
}) {
  const menuRef = useSidebarTextboxLabel()

  return (
    <RichTextMenu>
      <span ref={menuRef} className="hidden" aria-hidden="true" />
      {children}
      {showLinkControl && (
        <RichTextMenu.Group>
          <RichTextLinkControl editor={editor} readOnly={readOnly || !editorState} />
        </RichTextMenu.Group>
      )}
    </RichTextMenu>
  )
}
