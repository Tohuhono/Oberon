"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import type { ReactNode } from "react"

import { useAsyncAction } from "../../hooks/use-async-action"
import { useOberonNavigation } from "../../hooks/use-oberon"
import type { ComponentType } from "../../lib/dtd"
import { previewUrl } from "../../lib/utils"
import { Menu } from "../menu"

const usePuck = createUsePuck()

export function EditorHistory() {
  const getPuck = useGetPuck()
  const hasPast = usePuck(({ history }) => history.hasPast)
  const hasFuture = usePuck(({ history }) => history.hasFuture)

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={!hasPast}
        onClick={() => getPuck().history.back()}
      >
        Undo
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!hasFuture}
        onClick={() => getPuck().history.forward()}
      >
        Redo
      </Button>
    </>
  )
}

export const Header = ({
  routePath,
  type,
  isPublished,
  returnTo,
  historySlot,
  onSave,
  onPublish,
  onUnpublish,
}: {
  routePath: string
  type: ComponentType
  isPublished: boolean
  returnTo: string | null
  historySlot?: ReactNode
  onSave: (data: Data) => Promise<void>
  onPublish: (data: Data) => Promise<void>
  onUnpublish: () => Promise<void>
}) => {
  const { navigate } = useOberonNavigation()
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || routePath
  })
  const getPuck = useGetPuck()
  const { isPending, run } = useAsyncAction()

  return (
    <Menu title={title} path={type === "page" ? routePath : undefined}>
      {type === "shared" && (
        <Button variant="outline" size="sm" onClick={() => navigate(returnTo ?? "/cms/library")}>
          {returnTo ? "Back to Page" : "Back to library"}
        </Button>
      )}
      <EditorHistory />
      {historySlot}
      <Button
        onClick={() => window.open(previewUrl({ path: routePath }), "_blank")?.focus()}
        variant="outline"
        size="sm"
      >
        Preview
      </Button>
      {type === "page" && (
        <Button
          onClick={() => window.open(routePath, "_blank")?.focus()}
          variant="outline"
          size="sm"
        >
          View
        </Button>
      )}
      <Button
        disabled={isPending}
        variant="outline"
        onClick={() => run(() => onSave(getPuck().appState.data))}
        size="sm"
      >
        Save
      </Button>
      {isPublished && (
        <Button disabled={isPending} variant="outline" onClick={() => run(onUnpublish)} size="sm">
          Unpublish
        </Button>
      )}
      <Button
        disabled={isPending}
        onClick={() => run(() => onPublish(getPuck().appState.data))}
        size="sm"
      >
        Publish
      </Button>
    </Menu>
  )
}
