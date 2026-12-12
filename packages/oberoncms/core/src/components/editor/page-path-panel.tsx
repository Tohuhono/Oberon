"use client"

import { createUsePuck } from "@puckeditor/core"
import { Input } from "@tohuhono/ui/input"

import { parsePagePath } from "../../lib/utils"

const usePuck = createUsePuck()

export function PagePathPanel({
  currentPath,
  pendingPath,
  error,
  onChange,
}: {
  currentPath: string
  pendingPath: string
  error: string | null
  onChange: (nextPath: string) => void
}) {
  const hasSelectedItem = usePuck((state) => Boolean(state.selectedItem))
  if (hasSelectedItem && !error) return null

  return (
    <div className="mt-4 space-y-1 border-t pt-4">
      <label htmlFor="editor-page-path" className="text-xs font-medium">
        Page path
      </label>
      <Input
        id="editor-page-path"
        value={pendingPath}
        onChange={(event) => onChange(parsePagePath(event.currentTarget.value))}
      />
      {pendingPath !== currentPath && (
        <p className="text-xs text-muted-foreground">Applied when you Publish or Stage.</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
