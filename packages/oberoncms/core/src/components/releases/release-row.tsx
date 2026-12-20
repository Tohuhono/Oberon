"use client"

import { useMutation } from "@tanstack/react-query"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Link } from "@tohuhono/ui/link"
import { toast } from "@tohuhono/ui/toast"
import { Fragment } from "react"

import { useRefresh, reportError } from "../../hooks/use-oberon"
import type { OberonRelease, OberonSharedComponentRecord } from "../../lib/dtd"
import { getReleasePreviewHref } from "../../lib/releases"
import { rpc } from "../../lib/rpc-client"
import { getSharedComponentTitle, sharedComponentEditorUrl } from "../../lib/shared-components"
import { ConfirmDialog } from "../confirm-dialog"

export type ReleaseComponentCatalog = {
  pathsByKey: Map<string, string>
  sharedByKey: Map<string, OberonSharedComponentRecord>
}

function resolveReleaseEntryTarget(componentKey: string, catalog: ReleaseComponentCatalog) {
  const path = catalog.pathsByKey.get(componentKey)
  if (path) {
    return { label: path, editHref: `/cms/edit${path}` }
  }
  const shared = catalog.sharedByKey.get(componentKey)
  if (shared) {
    return {
      label: getSharedComponentTitle(shared.data, shared.key),
      editHref: sharedComponentEditorUrl(shared.key),
    }
  }
  return { label: componentKey, editHref: null }
}

function useReleaseActions(release: OberonRelease) {
  const refresh = useRefresh(rpc.releases.key())
  const refreshPublished = useRefresh(
    rpc.releases.key(),
    rpc.pages.key(),
    rpc.components.key(),
    rpc.revisions.key(),
  )
  const update = useMutation(
    rpc.releases.update.mutationOptions({ onSuccess: refresh, onError: reportError }),
  )
  const publish = useMutation(
    rpc.releases.publish.mutationOptions({
      onSuccess: () => {
        toast({ title: "Successfully published release " + release.title })
        return refreshPublished()
      },
      onError: reportError,
    }),
  )
  const remove = useMutation(rpc.releases.delete.mutationOptions({ onSuccess: refresh }))
  return {
    isPending: update.isPending || publish.isPending || remove.isPending,
    handleRemoveEntry: (componentKey: string) =>
      update.mutate({
        id: release.id,
        entries: Object.fromEntries(
          Object.entries(release.entries).filter(([key]) => key !== componentKey),
        ),
      }),
    handlePublishRelease: () => publish.mutate({ id: release.id }),
    handleDeleteRelease: () => remove.mutateAsync({ id: release.id }),
  }
}

export function OpenReleaseRow({
  canWrite,
  release,
  catalog,
}: {
  release: OberonRelease
  catalog: ReleaseComponentCatalog
  canWrite: boolean
}) {
  const { isPending, handleRemoveEntry, handlePublishRelease, handleDeleteRelease } =
    useReleaseActions(release)

  const entries = Object.keys(release.entries)

  return (
    <Fragment>
      <div className="font-medium">{release.title}</div>
      <a
        aria-label={`Preview ${release.title}`}
        className={buttonVariants({
          variant: "outline",
          size: "sm",
          className: "no-underline",
        })}
        href={getReleasePreviewHref(release.id)}
      >
        Preview
      </a>
      {canWrite ? (
        <>
          <Button
            aria-label={`Publish ${release.title}`}
            size="sm"
            disabled={isPending || entries.length === 0}
            onClick={handlePublishRelease}
          >
            Publish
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
        </>
      ) : (
        <span className="col-span-2" />
      )}
      <div className="col-span-4 pb-3 pl-4">
        {entries.length > 0 ? (
          <ul className="not-prose m-0 list-none space-y-1 p-0">
            {entries.map((componentKey) => {
              const target = resolveReleaseEntryTarget(componentKey, catalog)
              return (
                <li key={componentKey} className="flex items-center justify-between gap-2 text-sm">
                  {target.editHref ? (
                    <Link
                      className={buttonVariants({
                        variant: "ghost",
                        size: "link",
                        className: "no-underline",
                      })}
                      href={target.editHref}
                      prefetch={false}
                    >
                      {target.label}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{target.label}</span>
                  )}
                  <div className="flex items-center gap-1">
                    {target.editHref && (
                      <Link
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "no-underline",
                        })}
                        href={target.editHref}
                        prefetch={false}
                      >
                        Edit
                      </Link>
                    )}
                    {canWrite && (
                      <Button
                        aria-label={`Remove ${target.label} from ${release.title}`}
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleRemoveEntry(componentKey)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="m-0 text-xs text-muted-foreground">
            No changes staged yet. Open a Page or Custom component and click Stage to add it.
          </p>
        )}
      </div>
    </Fragment>
  )
}

export function PublishedReleaseRow({
  release,
  catalog,
}: {
  release: OberonRelease
  catalog: ReleaseComponentCatalog
}) {
  const entries = Object.keys(release.entries)

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{release.title}</span>
        <span className="text-xs">
          Published {release.publishedAt && <LocalDate date={release.publishedAt} />} by{" "}
          {release.publishedBy}
        </span>
      </div>
      {entries.length > 0 && (
        <ul className="not-prose m-0 list-none space-y-1 p-0 pl-4">
          {entries.map((componentKey) => {
            const target = resolveReleaseEntryTarget(componentKey, catalog)
            return (
              <li key={componentKey} className="text-sm">
                {target.editHref ? (
                  <Link
                    className="text-muted-foreground no-underline hover:underline"
                    href={target.editHref}
                    prefetch={false}
                  >
                    {target.label}
                  </Link>
                ) : (
                  <span>{target.label}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
