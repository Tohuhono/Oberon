"use client"

import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Input } from "@tohuhono/ui/input"
import { Link } from "@tohuhono/ui/link"
import { useState, useTransition } from "react"

import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import {
  PagePathSchema,
  type OberonPageMeta,
  type OberonRelease,
  type OberonReleaseEntry,
  type OberonSharedComponentRecord,
  type ReleaseListContextData,
} from "../lib/dtd"
import { getSharedComponentTitle } from "../lib/shared-components"
import { parsePagePath } from "../lib/utils"
import { Menu } from "./menu"

function getComponentLabel(
  componentKey: string,
  pagesByKey: Map<string, OberonPageMeta>,
  sharedByKey: Map<string, OberonSharedComponentRecord>,
) {
  const page = pagesByKey.get(componentKey)
  if (page) return `${page.path} (Page)`
  const shared = sharedByKey.get(componentKey)
  if (shared) return `${getSharedComponentTitle(shared.data, shared.key)} (Shared)`
  return `${componentKey} (Deleted)`
}

function getPreviewHref(release: OberonRelease, pagesByKey: Map<string, OberonPageMeta>) {
  for (const [componentKey, entry] of Object.entries(release.entries)) {
    const page = pagesByKey.get(componentKey)
    if (!page) continue
    if (entry.publication?.action === "unpublish") continue
    const targetPath = entry.path ?? page.path
    return `/cms/preview${targetPath === "/" ? "" : targetPath}?release=${encodeURIComponent(release.id)}`
  }
  return `/cms/preview?release=${encodeURIComponent(release.id)}`
}

function hasIndependentPublishConflict(
  release: OberonRelease,
  componentKey: string,
  entry: OberonReleaseEntry,
  pagesByKey: Map<string, OberonPageMeta>,
  sharedByKey: Map<string, OberonSharedComponentRecord>,
) {
  const component = pagesByKey.get(componentKey) ?? sharedByKey.get(componentKey)
  if (!component?.publishedAt) return false
  if (component.publishedAt > release.updatedAt) {
    if (
      entry.publication?.action === "publish" &&
      component.publishedRevisionId === entry.publication.revisionId
    ) {
      return false
    }
    return true
  }
  return false
}

function useReleaseCard({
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
  const { updateRelease, publishRelease, deleteRelease } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [isPending, startTransition] = useTransition()
  const [selectedKey, setSelectedKey] = useState(pages[0]?.key ?? sharedComponents[0]?.key ?? "")
  const [publicationAction, setPublicationAction] = useState<"none" | "publish" | "unpublish">(
    "publish",
  )
  const [stagedPath, setStagedPath] = useState("")
  const [pathError, setPathError] = useState<string | null>(null)

  const selectedPage = pagesByKey.get(selectedKey)
  const selectedComponent = selectedPage ?? sharedByKey.get(selectedKey)

  const handleStageEntry = () => {
    if (!selectedComponent) return
    setPathError(null)

    const nextEntry: OberonReleaseEntry = {}
    if (publicationAction === "publish") {
      nextEntry.publication = {
        action: "publish",
        revisionId: selectedComponent.latestRevisionId,
      }
    } else if (publicationAction === "unpublish") {
      nextEntry.publication = { action: "unpublish" }
    }

    if (selectedPage && stagedPath.trim()) {
      const parsed = PagePathSchema.safeParse(stagedPath.trim())
      if (!parsed.success) {
        setPathError(parsed.error.issues[0]?.message ?? "Invalid page path")
        return
      }
      nextEntry.path = parsed.data
    }

    if (!nextEntry.publication && !nextEntry.path) {
      setPathError("Select a publish/unpublish action or enter a new path")
      return
    }

    startTransition(async () => {
      await updateRelease({
        id: release.id,
        entries: {
          ...release.entries,
          [selectedComponent.key]: nextEntry,
        },
      })
      setStagedPath("")
      refresh()
    })
  }

  const handleRemoveEntry = (componentKey: string) => {
    startTransition(async () => {
      const nextEntries = Object.fromEntries(
        Object.entries(release.entries).filter(([key]) => key !== componentKey),
      )
      await updateRelease({
        id: release.id,
        entries: nextEntries,
      })
      refresh()
    })
  }

  const handlePublishRelease = () => {
    startTransition(async () => {
      await publishRelease({ id: release.id })
        .then(() => refresh())
        .catch(() => undefined)
    })
  }

  const handleDeleteRelease = () => {
    startTransition(async () => {
      await deleteRelease({ id: release.id })
      refresh()
    })
  }

  return {
    isPending,
    selectedKey,
    selectedPage,
    publicationAction,
    stagedPath,
    pathError,
    setSelectedKey: (value: string) => {
      setSelectedKey(value)
      setStagedPath("")
      setPathError(null)
    },
    setPublicationAction,
    setStagedPath,
    handleStageEntry,
    handleRemoveEntry,
    handlePublishRelease,
    handleDeleteRelease,
  }
}

function ReleaseCard({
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
  const {
    isPending,
    selectedKey,
    selectedPage,
    publicationAction,
    stagedPath,
    pathError,
    setSelectedKey,
    setPublicationAction,
    setStagedPath,
    handleStageEntry,
    handleRemoveEntry,
    handlePublishRelease,
    handleDeleteRelease,
  } = useReleaseCard({ release, pages, sharedComponents, pagesByKey, sharedByKey })

  const isOpen = release.status === "open"
  const entries = Object.entries(release.entries)

  return (
    <article className="space-y-4 rounded-lg border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{release.title}</h2>
            <span className="rounded-full border px-2 py-0.5 text-xs">
              {isOpen ? "Open" : "Published"}
            </span>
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
              href={getPreviewHref(release, pagesByKey)}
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
            <Button
              size="sm"
              variant="destructive"
              disabled={isPending}
              onClick={handleDeleteRelease}
            >
              Delete
            </Button>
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
                    {getComponentLabel(componentKey, pagesByKey, sharedByKey)}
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
        <div className="space-y-2 rounded border border-dashed p-3">
          <div className="text-sm font-medium">Stage a Component change</div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Select component for ${release.title}`}
              className="rounded border bg-background px-2 py-1 text-sm"
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.currentTarget.value)}
            >
              {pages.map((page) => (
                <option key={page.key} value={page.key}>
                  Page: {page.path}
                </option>
              ))}
              {sharedComponents.map((shared) => (
                <option key={shared.key} value={shared.key}>
                  Shared: {getSharedComponentTitle(shared.data, shared.key)}
                </option>
              ))}
            </select>
            <select
              aria-label={`Publication action for ${release.title}`}
              className="rounded border bg-background px-2 py-1 text-sm"
              value={publicationAction}
              onChange={(e) => {
                const value = e.currentTarget.value
                if (value === "none" || value === "publish" || value === "unpublish") {
                  setPublicationAction(value)
                }
              }}
            >
              <option value="publish">Publish latest</option>
              <option value="unpublish">Unpublish</option>
              <option value="none">No publication change</option>
            </select>
            {selectedPage && (
              <Input
                aria-label={`Staged path for ${release.title}`}
                placeholder="Optional new path (e.g. /new-url)"
                className="max-w-xs"
                value={stagedPath}
                onChange={(e) => setStagedPath(parsePagePath(e.currentTarget.value))}
              />
            )}
            <Button size="sm" variant="outline" disabled={isPending} onClick={handleStageEntry}>
              Stage change
            </Button>
          </div>
          {pathError && (
            <p role="alert" className="text-xs text-destructive">
              {pathError}
            </p>
          )}
        </div>
      )}
    </article>
  )
}

export function Releases({ data }: { data: ReleaseListContextData }) {
  const { createRelease } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [title, setTitle] = useState("")
  const [isCreating, startTransition] = useTransition()

  const pagesByKey = new Map(data.pages.map((page) => [page.key, page]))
  const sharedByKey = new Map(data.sharedComponents.map((shared) => [shared.key, shared]))

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return
    startTransition(async () => {
      await createRelease({ title: title.trim() })
      setTitle("")
      refresh()
    })
  }

  return (
    <div className="min-h-dvh bg-background">
      <Menu title="Releases" path="/cms/releases" />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-semibold">Releases</h1>
          <p className="text-sm text-muted-foreground">
            Batch publishes, unpublishes, and Page path renames across Components, preview them
            together, and publish atomically.
          </p>
        </header>

        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Release title"
            placeholder="Release title (e.g. Autumn launch)"
            className="max-w-sm"
            value={title}
            disabled={isCreating}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <Button type="submit" disabled={isCreating || !title.trim()}>
            Create Release
          </Button>
        </form>

        <div className="space-y-4">
          {data.releases.length ? (
            data.releases.map((release) => (
              <ReleaseCard
                key={release.id}
                release={release}
                pages={data.pages}
                sharedComponents={data.sharedComponents}
                pagesByKey={pagesByKey}
                sharedByKey={sharedByKey}
              />
            ))
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No Releases yet. Create one to stage batched changes.
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
