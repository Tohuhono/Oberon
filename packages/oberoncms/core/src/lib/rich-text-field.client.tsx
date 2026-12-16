"use client"

import { registerOverlayPortal, RichTextMenu, type RichtextField } from "@puckeditor/core"
import { Link2Icon, LinkBreak2Icon } from "@radix-ui/react-icons"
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
import { useCallback, useContext, useEffect, useId, useRef, useState, type RefObject } from "react"

import { OberonClient } from "../components/provider"
import {
  applyEditorLink,
  filterPagePaths,
  normalizePagePaths,
  removeEditorLink,
  type RichTextEditor,
} from "./rich-text-link"

type RichTextMenuProps = Parameters<NonNullable<RichtextField["renderMenu"]>>[0]

function useSidebarTextboxLabel() {
  const menuRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    // Puck's sidebar FieldLabel uses a div wrapper without wiring aria-label to TipTap's textbox.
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

function useOverlayPortalRef() {
  const overlayCleanupRef = useRef<(() => void) | undefined>(undefined)

  const registerPortalRef = useCallback((element: HTMLDivElement | null) => {
    overlayCleanupRef.current?.()
    overlayCleanupRef.current = element
      ? registerOverlayPortal(element, { disableDrag: true })
      : undefined
  }, [])

  useEffect(() => {
    return () => {
      overlayCleanupRef.current?.()
    }
  }, [])

  return registerPortalRef
}

function useRichTextLinkPicker(
  editor: RichTextEditor,
  readOnly: boolean,
  editLinkOnClick: boolean,
  anchorRef: RefObject<HTMLSpanElement | null>,
) {
  const getAllPaths = useContext(OberonClient)?.actions.getAllPaths
  const [open, setOpen] = useState(false)
  const [href, setHref] = useState("")
  const [openInNewTab, setOpenInNewTab] = useState(false)
  const [pages, setPages] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadIdRef = useRef(0)
  const isLinkActive = Boolean(editor?.isActive("link"))

  const openPicker = useCallback(
    (initial?: { href: string; openInNewTab: boolean }) => {
      if (!editor || readOnly) {
        return
      }

      const attrs = editor.getAttributes("link")
      setHref(initial?.href ?? (typeof attrs.href === "string" ? attrs.href : ""))
      setOpenInNewTab(initial?.openInNewTab ?? attrs.target === "_blank")
      setOpen(true)

      if (!getAllPaths) {
        setPages([])
        setLoading(false)
        setError(null)
        return
      }

      const loadId = loadIdRef.current + 1
      loadIdRef.current = loadId
      setLoading(true)
      setError(null)

      void getAllPaths()
        .then((rows) => {
          if (loadIdRef.current === loadId) {
            setPages(normalizePagePaths(rows))
          }
        })
        .catch(() => {
          if (loadIdRef.current === loadId) {
            setError("Could not load pages.")
          }
        })
        .finally(() => {
          if (loadIdRef.current === loadId) {
            setLoading(false)
          }
        })
    },
    [editor, getAllPaths, readOnly],
  )

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        openPicker()
      } else {
        loadIdRef.current += 1
        setOpen(false)
      }
    },
    [openPicker],
  )

  useEffect(() => {
    return () => {
      loadIdRef.current += 1
    }
  }, [])

  useEffect(() => {
    if (!editor || editor.isDestroyed || readOnly || !editLinkOnClick) {
      return
    }

    let attachedDom: HTMLElement | null = null
    let openTimer: number | undefined

    const handleClick = (event: MouseEvent) => {
      // Inline canvas editors live inside Puck's preview iframe, so event.target is from the iframe realm.
      const target = event.target
      if (
        !target ||
        typeof target !== "object" ||
        !("closest" in target) ||
        typeof target.closest !== "function"
      ) {
        return
      }

      const anchor = target.closest("a")
      if (!anchor) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      const nextInitial = {
        href: anchor.getAttribute("href") ?? "",
        openInNewTab: anchor.getAttribute("target") === "_blank",
      }
      window.clearTimeout(openTimer)
      openTimer = window.setTimeout(() => {
        openPicker(nextInitial)
      }, 0)
    }

    const attach = () => {
      if (attachedDom || editor.isDestroyed) {
        return
      }

      let dom: HTMLElement
      try {
        dom = editor.view.dom
      } catch {
        return
      }

      const menuDocument = anchorRef.current?.ownerDocument
      if (menuDocument && dom.ownerDocument !== menuDocument) {
        return
      }

      attachedDom = dom
      dom.addEventListener("click", handleClick, true)
    }

    attach()
    editor.on("mount", attach)

    return () => {
      editor.off("mount", attach)
      window.clearTimeout(openTimer)
      attachedDom?.removeEventListener("click", handleClick, true)
    }
  }, [anchorRef, editLinkOnClick, editor, openPicker, readOnly])

  const applyLink = useCallback(
    (rawHref: string) => {
      if (applyEditorLink(editor, { href: rawHref, openInNewTab })) {
        setOpen(false)
      }
    },
    [editor, openInNewTab],
  )

  const removeLink = useCallback(() => {
    if (removeEditorLink(editor)) {
      setOpen(false)
    }
  }, [editor])

  const { trimmedHref, filteredPages, showCustomOption } = filterPagePaths(pages, href)

  return {
    open,
    href,
    trimmedHref,
    openInNewTab,
    filteredPages,
    showCustomOption,
    hasPageLookup: Boolean(getAllPaths),
    loading,
    error,
    isLinkActive,
    setHref,
    setOpenInNewTab,
    handleOpenChange,
    applyLink,
    removeLink,
  }
}

function RichTextLinkControl({
  editor,
  readOnly,
  editLinkOnClick,
}: {
  editor: RichTextEditor
  readOnly: boolean
  editLinkOnClick: boolean
}) {
  const anchorRef = useRef<HTMLSpanElement>(null)
  const newTabId = useId()
  const registerPortalRef = useOverlayPortalRef()
  const {
    open,
    href,
    trimmedHref,
    openInNewTab,
    filteredPages,
    showCustomOption,
    hasPageLookup,
    loading,
    error,
    isLinkActive,
    setHref,
    setOpenInNewTab,
    handleOpenChange,
    applyLink,
    removeLink,
  } = useRichTextLinkPicker(editor, readOnly, editLinkOnClick, anchorRef)

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <span ref={anchorRef}>
        <RichTextMenu.Control
          icon={<Link2Icon />}
          title={isLinkActive ? "Edit link" : "Add link"}
          active={isLinkActive || open}
          disabled={readOnly || !editor}
          onClick={(event) => {
            event.stopPropagation()
            handleOpenChange(!open)
          }}
        />
      </span>
      <PopoverContent
        ref={registerPortalRef}
        anchor={anchorRef}
        align="start"
        data-puck-rte-menu="true"
        className="w-80 p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={href}
            onValueChange={setHref}
            placeholder={hasPageLookup ? "Search pages or enter URL..." : "Enter URL..."}
            aria-label="Link URL"
          />
          <CommandList>
            {loading && (
              <div className="px-3 py-2 text-xs text-muted-foreground">Loading pages...</div>
            )}
            {error && (
              <p role="alert" className="px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            {showCustomOption && (
              <CommandGroup heading="Custom link">
                <CommandItem
                  value={`custom:${trimmedHref}`}
                  onSelect={() => applyLink(trimmedHref)}
                >
                  Use &ldquo;{trimmedHref}&rdquo;
                </CommandItem>
              </CommandGroup>
            )}
            {filteredPages.length > 0 && (
              <CommandGroup heading="Pages">
                {filteredPages.map((pagePath) => (
                  <CommandItem key={pagePath} value={pagePath} onSelect={() => applyLink(pagePath)}>
                    {pagePath}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {!loading && !error && !showCustomOption && filteredPages.length === 0 && (
              <CommandEmpty>
                {hasPageLookup
                  ? "No matching pages. Type any path or URL."
                  : "Type any path or URL."}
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
              <Button type="button" variant="outline" size="sm" onClick={removeLink}>
                <LinkBreak2Icon className="mr-1 size-3.5" />
                Remove
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" size="sm" disabled={!trimmedHref} onClick={() => applyLink(href)}>
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function OberonRichTextMenu({
  children,
  editor,
  readOnly,
  showLinkControl = true,
  editLinkOnClick = true,
}: RichTextMenuProps & {
  showLinkControl?: boolean
  editLinkOnClick?: boolean
}) {
  const menuRef = useSidebarTextboxLabel()

  return (
    <RichTextMenu>
      <span ref={menuRef} className="hidden" aria-hidden="true" />
      {children}
      {showLinkControl && (
        <RichTextMenu.Group>
          <RichTextLinkControl
            editor={editor}
            readOnly={readOnly}
            editLinkOnClick={editLinkOnClick}
          />
        </RichTextMenu.Group>
      )}
    </RichTextMenu>
  )
}
