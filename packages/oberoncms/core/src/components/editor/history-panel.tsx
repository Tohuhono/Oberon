"use client"

import { InfoCircledIcon } from "@radix-ui/react-icons"
import { useMutation, useIsMutating } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Popover, PopoverContent, PopoverTrigger } from "@tohuhono/ui/popover"

import { reportError } from "../../hooks/use-oberon"
import type { OberonRevisionMeta } from "../../lib/dtd"
import { previewUrl } from "../../lib/utils"

function RevisionStatusDot({
  status,
  decorative = false,
}: {
  status: "live" | "unpublished" | "none"
  decorative?: boolean
}) {
  if (status === "live") {
    return (
      <span
        className="inline-block size-2 shrink-0 rounded-full bg-primary"
        aria-hidden={decorative || undefined}
        aria-label={decorative ? undefined : "Live"}
        title={decorative ? undefined : "Live"}
      />
    )
  }

  if (status === "unpublished") {
    return (
      <span
        className="inline-block size-2 shrink-0 rounded-full border border-foreground"
        aria-hidden={decorative || undefined}
        aria-label={decorative ? undefined : "Unpublished"}
        title={decorative ? undefined : "Unpublished"}
      />
    )
  }

  return <span className="inline-block size-2 shrink-0" aria-hidden="true" />
}

export function HistoryPanel({
  path,
  latestRevisionId,
  publishedRevisionId,
  revisions,
  onRestore,
}: {
  path: string
  latestRevisionId: string
  publishedRevisionId: string | null
  revisions: OberonRevisionMeta[]
  onRestore: (revisionId: string) => Promise<void>
}) {
  const isPending = useIsMutating({ mutationKey: ["editor"] }) > 0
  const { mutate: restore } = useMutation({
    mutationKey: ["editor"],
    onError: reportError,
    mutationFn: onRestore,
  })

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Restoring creates a new unpublished revision.</span>
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                aria-label="Revision status legend"
              />
            }
          >
            <InfoCircledIcon className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 space-y-2 p-3 text-xs">
            <div className="flex items-center gap-2">
              <RevisionStatusDot status="live" decorative />
              <span>Live — currently published revision</span>
            </div>
            <div className="flex items-center gap-2">
              <RevisionStatusDot status="unpublished" decorative />
              <span>Unpublished — latest revision</span>
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <div className="space-y-2">
        {revisions.map((revision) => {
          const isLatest = revision.revisionId === latestRevisionId
          const isPublished = revision.revisionId === publishedRevisionId
          const status = isPublished ? "live" : isLatest ? "unpublished" : "none"

          return (
            <div key={revision.revisionId} className="flex items-center justify-between gap-2 py-1">
              <div className="flex min-w-0 items-center gap-2">
                <RevisionStatusDot status={status} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{revision.createdBy}</div>
                  <div className="text-xs text-muted-foreground">
                    <LocalDate date={revision.createdAt} />
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    window
                      .open(previewUrl({ path, revisionId: revision.revisionId }), "_blank")
                      ?.focus()
                  }
                >
                  Preview
                </Button>
                {!isLatest && (
                  <Button
                    size="sm"
                    variant="outline"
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
    </div>
  )
}
