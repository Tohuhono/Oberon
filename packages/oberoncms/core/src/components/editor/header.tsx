"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import { useState } from "react"

import { useOberonNavigation } from "../../hooks/use-oberon"
import type { ComponentType } from "../../lib/dtd"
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
  componentKey,
  type,
  returnTo,
  onPublish,
}: {
  componentKey: string
  type: ComponentType
  returnTo: string | null
  onPublish: (data: Data) => Promise<void>
}) => {
  const { navigate } = useOberonNavigation()
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || componentKey
  })
  const getPuck = useGetPuck()
  const [isPublishing, setIsPublishing] = useState(false)

  return (
    <Menu title={title} path={type === "page" ? componentKey : undefined}>
      {type === "shared" && (
        <Button variant="outline" size="sm" onClick={() => navigate(returnTo ?? "/cms/library")}>
          {returnTo ? "Back to Page" : "Back to library"}
        </Button>
      )}
      <EditorHistory />
      <Button
        onClick={() => window.open(`/cms/preview${componentKey}`, "_blank")?.focus()}
        variant="outline"
        size="sm"
      >
        Preview
      </Button>
      {type === "page" && (
        <Button
          onClick={() => window.open(componentKey, "_blank")?.focus()}
          variant="outline"
          size="sm"
        >
          View
        </Button>
      )}
      <Button
        disabled={isPublishing}
        onClick={async () => {
          setIsPublishing(true)
          try {
            await onPublish(getPuck().appState.data)
          } finally {
            setIsPublishing(false)
          }
        }}
        size="sm"
      >
        Publish
      </Button>
    </Menu>
  )
}
