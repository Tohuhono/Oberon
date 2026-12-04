"use client"

import { useGetPuck, createUsePuck, type Data } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tohuhono/ui/dialog"
import { useState } from "react"

import { useOberonNavigation } from "../../hooks/use-oberon"
import type { ComponentType, OberonRevisionMeta } from "../../lib/dtd"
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

function RevisionHistoryDialog({
  routePath,
  latestRevisionId,
  publishedRevisionId,
  revisions,
  onRestore,
}: {
  routePath: string
  latestRevisionId: string
  publishedRevisionId: string | null
  revisions: OberonRevisionMeta[]
  onRestore: (revisionId: string) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>History</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Revision History</DialogTitle>
          <DialogDescription>
            Restoring an earlier revision creates a new unpublished revision.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {revisions.map((revision) => {
            const isLatest = revision.revisionId === latestRevisionId
            const isPublished = revision.revisionId === publishedRevisionId
            return (
              <div
                key={revision.revisionId}
                className="flex items-center justify-between gap-2 rounded border p-2 text-sm"
              >
                <div>
                  <div className="flex items-center gap-1 font-medium">
                    <span>{revision.createdBy}</span>
                    {isPublished && (
                      <span className="rounded-full border px-1.5 py-0.5 text-xs">Published</span>
                    )}
                    {isLatest && (
                      <span className="rounded-full border px-1.5 py-0.5 text-xs">Latest</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <LocalDate date={revision.createdAt} />
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      window
                        .open(
                          `/cms/preview${routePath === "/" ? "" : routePath}?revision=${encodeURIComponent(revision.revisionId)}`,
                          "_blank",
                        )
                        ?.focus()
                    }
                  >
                    Preview
                  </Button>
                  {!isLatest && (
                    <Button
                      size="sm"
                      disabled={restoringId !== null}
                      onClick={async () => {
                        setRestoringId(revision.revisionId)
                        try {
                          await onRestore(revision.revisionId)
                          setOpen(false)
                        } finally {
                          setRestoringId(null)
                        }
                      }}
                    >
                      Restore
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export const Header = ({
  routePath,
  type,
  latestRevisionId,
  publishedRevisionId,
  revisions,
  returnTo,
  onSave,
  onPublish,
  onUnpublish,
  onRestore,
}: {
  componentKey: string
  routePath: string
  type: ComponentType
  latestRevisionId: string
  publishedRevisionId: string | null
  revisions: OberonRevisionMeta[]
  returnTo: string | null
  onSave: (data: Data) => Promise<void>
  onPublish: (data: Data) => Promise<void>
  onUnpublish: () => Promise<void>
  onRestore: (revisionId: string) => Promise<void>
}) => {
  const { navigate } = useOberonNavigation()
  const title = usePuck((s) => {
    const propsTitle = s.appState.data.root.props?.title
    if (typeof propsTitle === "string" && propsTitle) return propsTitle
    return s.appState.data.root.title || routePath
  })
  const getPuck = useGetPuck()
  const [isBusy, setIsBusy] = useState(false)

  return (
    <Menu title={title} path={type === "page" ? routePath : undefined}>
      {type === "shared" && (
        <Button variant="outline" size="sm" onClick={() => navigate(returnTo ?? "/cms/library")}>
          {returnTo ? "Back to Page" : "Back to library"}
        </Button>
      )}
      <EditorHistory />
      <RevisionHistoryDialog
        routePath={routePath}
        latestRevisionId={latestRevisionId}
        publishedRevisionId={publishedRevisionId}
        revisions={revisions}
        onRestore={onRestore}
      />
      <Button
        onClick={() =>
          window.open(`/cms/preview${routePath === "/" ? "" : routePath}`, "_blank")?.focus()
        }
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
        disabled={isBusy}
        variant="outline"
        onClick={async () => {
          setIsBusy(true)
          try {
            await onSave(getPuck().appState.data)
          } finally {
            setIsBusy(false)
          }
        }}
        size="sm"
      >
        Save
      </Button>
      {publishedRevisionId && (
        <Button
          disabled={isBusy}
          variant="outline"
          onClick={async () => {
            setIsBusy(true)
            try {
              await onUnpublish()
            } finally {
              setIsBusy(false)
            }
          }}
          size="sm"
        >
          Unpublish
        </Button>
      )}
      <Button
        disabled={isBusy}
        onClick={async () => {
          setIsBusy(true)
          try {
            await onPublish(getPuck().appState.data)
          } finally {
            setIsBusy(false)
          }
        }}
        size="sm"
      >
        Publish
      </Button>
    </Menu>
  )
}
