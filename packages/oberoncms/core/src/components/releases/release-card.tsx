"use client"

import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Link } from "@tohuhono/ui/link"

import { useAsyncAction } from "../../hooks/use-async-action"
import { useOberonActions, useOberonNavigation } from "../../hooks/use-oberon"
import type { OberonPageMeta, OberonRelease, OberonSharedComponentRecord } from "../../lib/dtd"
import {
  getReleaseComponentLabel,
  getReleasePreviewHref,
  hasIndependentPublishConflict,
} from "../../lib/releases"
import { ConfirmDialog } from "../confirm-dialog"
import { StatusBadge } from "../status-badge"
import { ReleaseEntryForm } from "./release-entry-form"

function useReleaseCardActions(release: OberonRelease) {
  const { updateRelease, publishRelease, deleteRelease } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending, run } = useAsyncAction()

  const handleRemoveEntry = (componentKey: string) => {
    run(async () => {
      const nextEntries = Object.fromEntries(
        Object.entries(release.entries).filter(([key]) => key !== componentKey),
      )
      await updateRelease({ id: release.id, entries: nextEntries })
      refresh()
    })
  }

  const handlePublishRelease = () => {
    run(async () => {
      await publishRelease({ id: release.id })
      refresh()
    })
  }

  const handleDeleteRelease = async () => {
    await deleteRelease({ id: release.id })
    refresh()
  }

  return {
    isPending,
    handleRemoveEntry,
    handlePublishRelease,
    handleDeleteRelease,
  }
}

export function ReleaseCard({
  release,
  pages,
  sharedComponents,
  pagesByKey,
  sharedByKey,
}: {
  release: OberonRelease
  pages: OberonPageMeta[]
  sharedComponents: OberonSharedComponentRecord[]
  pagesByKey: Map<string, OberonPageMeta>
  sharedByKey: Map<string, OberonSharedComponentRecord>
}) {
  const { isPending, handleRemoveEntry, handlePublishRelease, handleDeleteRelease } =
    useReleaseCardActions(release)

  const isOpen = release.status === "open"
  const entries = Object.entries(release.entries)

  return (
    <article className="space-y-4 rounded-lg border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{release.title}</h2>
            <StatusBadge>{isOpen ? "Open" : "Published"}</StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground">
            {isOpen ? (
              <>
                Updated <LocalDate date={release.updatedAt} /> by {release.updatedBy}
              </>
            ) : (
              <>
                Published {release.publishedAt && <LocalDate date={release.publishedAt} />} by{" "}
                {release.publishedBy}
              </>
            )}
          </p>
        </div>
        {isOpen && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={getReleasePreviewHref(release, pagesByKey)}
              prefetch={false}
            >
              Preview Release
            </Link>
            <Button
              size="sm"
              disabled={isPending || entries.length === 0}
              onClick={handlePublishRelease}
            >
              Publish Release
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  aria-label={`Delete ${release.title}`}
                  size="sm"
                  variant="destructive"
                  disabled={isPending}
                />
              }
              triggerLabel="Delete"
              title="Delete Release?"
              description={`This permanently deletes "${release.title}" without publishing its staged changes.`}
              confirmLabel="Delete"
              disabled={isPending}
              onConfirm={handleDeleteRelease}
            />
          </div>
        )}
      </div>

      {entries.length > 0 ? (
        <ul className="space-y-2">
          {entries.map(([componentKey, entry]) => {
            const conflict =
              isOpen &&
              hasIndependentPublishConflict(release, componentKey, entry, pagesByKey, sharedByKey)
            return (
              <li
                key={componentKey}
                className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="font-medium">
                    {getReleaseComponentLabel(componentKey, pagesByKey, sharedByKey)}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                    {entry.publication?.action === "publish" && (
                      <span>Publish revision {entry.publication.revisionId.slice(0, 8)}</span>
                    )}
                    {entry.publication?.action === "unpublish" && <span>Unpublish</span>}
                    {entry.path && <span>Rename path → {entry.path}</span>}
                    {conflict && (
                      <span className="text-amber-600 dark:text-amber-400">
                        Published independently since staged (last publish wins)
                      </span>
                    )}
                  </div>
                </div>
                {isOpen && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleRemoveEntry(componentKey)}
                  >
                    Remove
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No changes staged in this Release yet.</p>
      )}

      {isOpen && (pages.length > 0 || sharedComponents.length > 0) && (
        <ReleaseEntryForm
          release={release}
          pages={pages}
          sharedComponents={sharedComponents}
          pagesByKey={pagesByKey}
          sharedByKey={sharedByKey}
        />
      )}
    </article>
  )
}
