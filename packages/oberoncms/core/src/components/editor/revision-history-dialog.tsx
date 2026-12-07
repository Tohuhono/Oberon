"use client"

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

import { useAsyncAction } from "../../hooks/use-async-action"
import type { OberonRevisionMeta } from "../../lib/dtd"
import { previewUrl } from "../../lib/utils"
import { StatusBadge } from "../status-badge"

function useRevisionHistory(onRestore: (revisionId: string) => Promise<void>) {
  const [open, setOpen] = useState(false)
  const { isPending, run } = useAsyncAction()

  const restore = (revisionId: string) => {
    run(async () => {
      await onRestore(revisionId)
      setOpen(false)
    })
  }

  return { open, setOpen, isPending, restore }
}

export function RevisionHistoryDialog({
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
  const { open, setOpen, isPending, restore } = useRevisionHistory(onRestore)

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
                    {isPublished && <StatusBadge className="px-1.5">Published</StatusBadge>}
                    {isLatest && <StatusBadge className="px-1.5">Latest</StatusBadge>}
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
                          previewUrl({ path: routePath, revisionId: revision.revisionId }),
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
                      disabled={isPending}
                      onClick={() => restore(revision.revisionId)}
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
