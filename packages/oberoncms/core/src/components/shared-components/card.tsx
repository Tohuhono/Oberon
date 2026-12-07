"use client"

import { LayersIcon } from "@radix-ui/react-icons"
import { buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Link } from "@tohuhono/ui/link"

import type { OberonSharedComponentRecord } from "../../lib/dtd"
import {
  getSharedComponentExposures,
  getSharedComponentTitle,
  sharedComponentEditorUrl,
} from "../../lib/shared-components"
import { DeleteSharedComponentDialog } from "./delete-dialog"

export function SharedComponentCard({
  sharedComponent,
  canWrite,
  nestedInCount,
}: {
  sharedComponent: OberonSharedComponentRecord
  canWrite: boolean
  nestedInCount: number
}) {
  const labels = getSharedComponentExposures(sharedComponent.data).map(({ label }) => label)
  const componentTypes = [...new Set(sharedComponent.data.content.map(({ type }) => type))]
  const componentUrl = canWrite
    ? sharedComponentEditorUrl(sharedComponent.key)
    : `/cms/preview${sharedComponent.key}`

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
        {canWrite && <DeleteSharedComponentDialog componentKey={sharedComponent.key} />}
        <Link className={buttonVariants({ size: "sm" })} href={componentUrl}>
          {canWrite ? "Edit source" : "Preview source"}
        </Link>
      </div>
    </article>
  )
}
