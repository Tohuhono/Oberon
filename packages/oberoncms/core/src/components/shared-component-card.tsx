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

import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonSharedComponentRecord } from "../lib/dtd"
import { sourceEditorUrl } from "../lib/shared-components"

export function SharedComponentCard({
  source,
  canWrite,
  nestedInCount,
}: {
  source: OberonSharedComponentRecord
  canWrite: boolean
  nestedInCount: number
}) {
  const labels = source.data.exposures.map(({ label }) => label)
  const componentTypes = [...new Set(source.data.tree.content.map(({ type }) => type))]
  const sourceUrl = sourceEditorUrl(source.key, null)

  return (
    <article className="rounded-lg border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <LayersIcon aria-hidden="true" className="text-primary" />
        <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-xs">
          {labels.length
            ? `${labels.length} Exposed prop${labels.length === 1 ? "" : "s"}`
            : "Fully shared"}
        </span>
      </div>
      <h2 className="mt-3 text-lg font-semibold">
        <Link className="hover:underline" href={sourceUrl}>
          {source.data.name}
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
        Updated <LocalDate date={source.updatedAt} />
      </p>
      {nestedInCount > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Nested in {nestedInCount} Shared component{nestedInCount === 1 ? "" : "s"}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        {canWrite && <DeleteSharedComponent componentKey={source.key} />}
        <Link className={buttonVariants({ size: "sm" })} href={sourceUrl}>
          {canWrite ? "Edit source" : "View source"}
        </Link>
      </div>
    </article>
  )
}

function DeleteSharedComponent({ componentKey }: { componentKey: string }) {
  const { deleteComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDeleting, startTransition] = useTransition()

  const deleteSource = () => {
    setError(null)
    startTransition(async () => {
      try {
        await deleteComponent({ key: componentKey })
        setOpen(false)
        refresh()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not delete Shared component.")
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        setError(null)
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="destructive" />}>Delete</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Shared component?</DialogTitle>
          <DialogDescription>
            Published Pages and other Shared components will omit this content. Browser drafts are
            not checked.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" disabled={isDeleting} onClick={deleteSource}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
