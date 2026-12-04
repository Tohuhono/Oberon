"use client"

import { LayersIcon } from "@radix-ui/react-icons"
import { Button, buttonVariants } from "@tohuhono/ui/button"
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
import { Link } from "@tohuhono/ui/link"
import { useState, useTransition } from "react"

import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonSharedComponentRecord } from "../lib/dtd"
import {
  getSharedComponentExposures,
  getSharedComponentTitle,
  sharedComponentEditorUrl,
} from "../lib/shared-components"

export function SharedComponentCard({
  sharedComponent,
  canWrite,
  nestedInCount,
}: {
  sharedComponent: OberonSharedComponentRecord
  canWrite: boolean
  nestedInCount: number
}) {
  const { unpublishComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [isUnpublishing, startUnpublish] = useTransition()
  const labels = getSharedComponentExposures(sharedComponent.data).map(({ label }) => label)
  const componentTypes = [...new Set(sharedComponent.data.content.map(({ type }) => type))]
  const componentUrl = canWrite
    ? sharedComponentEditorUrl(sharedComponent.key)
    : `/cms/preview${sharedComponent.key}`
  const isPublished = sharedComponent.publishedRevisionId !== null
  const hasUnpublishedChanges =
    isPublished && sharedComponent.publishedRevisionId !== sharedComponent.latestRevisionId

  return (
    <article className="rounded-lg border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayersIcon aria-hidden="true" className="text-primary" />
          <span className="rounded-full border px-2 py-0.5 text-xs">
            {isPublished
              ? hasUnpublishedChanges
                ? "Published (edited)"
                : "Published"
              : "Unpublished"}
          </span>
        </div>
        <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-xs">
          {labels.length
            ? `${labels.length} Exposed prop${labels.length === 1 ? "" : "s"}`
            : "Fully shared"}
        </span>
      </div>
      <h2 className="mt-3 text-lg font-semibold">
        <Link className="hover:underline" href={componentUrl}>
          {getSharedComponentTitle(sharedComponent.data, sharedComponent.key)}
        </Link>
      </h2>
      <p className="mt-1 min-h-5 text-xs text-muted-foreground">
        {labels.length ? labels.join(" / ") : "The complete design stays connected to this source."}
      </p>
      <div className="mt-3 flex min-h-6 flex-wrap gap-1">
        {componentTypes.length
          ? componentTypes.slice(0, 4).map((type) => (
              <span key={type} className="rounded bg-muted px-2 py-1 text-xs">
                {type}
              </span>
            ))
          : "An empty canvas, ready for your design"}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Updated <LocalDate date={sharedComponent.updatedAt} />
      </p>
      {nestedInCount > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Nested in {nestedInCount} Shared component{nestedInCount === 1 ? "" : "s"}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        {canWrite && isPublished && (
          <Button
            size="sm"
            variant="outline"
            disabled={isUnpublishing}
            onClick={() => {
              startUnpublish(async () => {
                await unpublishComponent({ key: sharedComponent.key })
                refresh()
              })
            }}
          >
            Unpublish
          </Button>
        )}
        {canWrite && <DeleteSharedComponent componentKey={sharedComponent.key} />}
        <Link className={buttonVariants({ size: "sm" })} href={componentUrl}>
          {canWrite ? "Edit source" : "Preview source"}
        </Link>
      </div>
    </article>
  )
}

function useDeleteSharedComponent(componentKey: string) {
  const { deleteComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDeleting, startTransition] = useTransition()

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    setError(null)
  }

  const deleteSharedComponent = () => {
    setError(null)
    startTransition(async () => {
      try {
        await deleteComponent({ key: componentKey })
        clearLocalData(componentKey)
        setOpen(false)
        refresh()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not delete Shared component.")
      }
    })
  }

  return { open, error, isDeleting, onOpenChange, deleteSharedComponent }
}

function DeleteSharedComponent({ componentKey }: { componentKey: string }) {
  const { open, error, isDeleting, onOpenChange, deleteSharedComponent } =
    useDeleteSharedComponent(componentKey)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Delete</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Shared component?</DialogTitle>
          <DialogDescription>
            Published Pages and other Shared components will omit this content. Deleting a Shared
            component does not check browser drafts.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" disabled={isDeleting} onClick={deleteSharedComponent}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
