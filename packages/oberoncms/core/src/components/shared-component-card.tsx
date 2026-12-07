"use client"

import { LayersIcon } from "@radix-ui/react-icons"
import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Link } from "@tohuhono/ui/link"

import { useAsyncAction } from "../hooks/use-async-action"
import { clearLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonSharedComponentRecord } from "../lib/dtd"
import {
  getSharedComponentExposures,
  getSharedComponentTitle,
  sharedComponentEditorUrl,
} from "../lib/shared-components"
import { getPublicationStatusLabel } from "../lib/utils"
import { ConfirmDialog } from "./confirm-dialog"
import { StatusBadge } from "./status-badge"

function useSharedComponentCard(componentKey: string) {
  const { unpublishComponent, deleteComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending: isUnpublishing, run } = useAsyncAction()

  const handleUnpublish = () => {
    run(async () => {
      await unpublishComponent({ key: componentKey })
      refresh()
    })
  }

  const handleDelete = async () => {
    await deleteComponent({ key: componentKey })
    clearLocalData(componentKey)
    refresh()
  }

  return { isUnpublishing, handleUnpublish, handleDelete }
}

export function SharedComponentCard({
  sharedComponent,
  canWrite,
  nestedInCount,
}: {
  sharedComponent: OberonSharedComponentRecord
  canWrite: boolean
  nestedInCount: number
}) {
  const { isUnpublishing, handleUnpublish, handleDelete } = useSharedComponentCard(
    sharedComponent.key,
  )
  const labels = getSharedComponentExposures(sharedComponent.data).map(({ label }) => label)
  const componentTypes = [...new Set(sharedComponent.data.content.map(({ type }) => type))]
  const componentUrl = sharedComponentEditorUrl(sharedComponent.key)
  const title = getSharedComponentTitle(sharedComponent.data, sharedComponent.key)
  const isPublished = sharedComponent.publishedRevisionId !== null

  return (
    <article className="rounded-lg border bg-card p-4 text-card-foreground">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayersIcon aria-hidden="true" className="text-primary" />
          <StatusBadge>{getPublicationStatusLabel(sharedComponent)}</StatusBadge>
        </div>
        <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-xs">
          {labels.length
            ? `${labels.length} Exposed prop${labels.length === 1 ? "" : "s"}`
            : "Fully shared"}
        </span>
      </div>
      <h2 className="mt-3 text-lg font-semibold">
        {canWrite ? (
          <Link className="hover:underline" href={componentUrl}>
            {title}
          </Link>
        ) : (
          title
        )}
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
          <Button size="sm" variant="outline" disabled={isUnpublishing} onClick={handleUnpublish}>
            Unpublish
          </Button>
        )}
        {canWrite && (
          <ConfirmDialog
            trigger={<Button size="sm" variant="destructive" />}
            triggerLabel="Delete"
            title="Delete Shared component?"
            description="Published Pages and other Shared components will omit this content. Deleting a Shared component does not check browser drafts."
            confirmLabel="Delete"
            onConfirm={handleDelete}
          />
        )}
        {canWrite && (
          <Link className={buttonVariants({ size: "sm" })} href={componentUrl}>
            Edit source
          </Link>
        )}
      </div>
    </article>
  )
}
