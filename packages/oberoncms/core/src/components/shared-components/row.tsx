"use client"

import { Button, buttonVariants } from "@tohuhono/ui/button"
import { LocalDate } from "@tohuhono/ui/date"
import { Link } from "@tohuhono/ui/link"
import { TableCell, TableRow } from "@tohuhono/ui/table"

import { useAsyncAction } from "../../hooks/use-async-action"
import { useOberonActions, useOberonNavigation } from "../../hooks/use-oberon"
import type { OberonSharedComponentRecord } from "../../lib/dtd"
import { getSharedComponentTitle, sharedComponentEditorUrl } from "../../lib/shared-components"
import { getPublicationStatusLabel } from "../../lib/utils"
import { StatusBadge } from "../status-badge"
import { DeleteSharedComponentDialog } from "./delete-dialog"

function useUnpublishSharedComponent(componentKey: string) {
  const { unpublishComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const { isPending: isUnpublishing, run } = useAsyncAction()

  const handleUnpublish = () => {
    run(async () => {
      await unpublishComponent({ key: componentKey })
      refresh()
    })
  }

  return { isUnpublishing, handleUnpublish }
}

export function SharedComponentRow({
  sharedComponent,
  canWrite,
}: {
  sharedComponent: OberonSharedComponentRecord
  canWrite: boolean
}) {
  const { isUnpublishing, handleUnpublish } = useUnpublishSharedComponent(sharedComponent.key)
  const componentUrl = sharedComponentEditorUrl(sharedComponent.key)
  const title = getSharedComponentTitle(sharedComponent.data, sharedComponent.key)
  const isPublished = sharedComponent.publishedRevisionId !== null

  return (
    <TableRow>
      <th scope="row" className="min-w-36 p-2 text-left font-medium wrap-anywhere">
        {canWrite ? (
          <Link className="hover:underline" href={componentUrl}>
            {title}
          </Link>
        ) : (
          title
        )}
      </th>
      <TableCell className="whitespace-nowrap">
        <StatusBadge>{getPublicationStatusLabel(sharedComponent)}</StatusBadge>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <LocalDate date={sharedComponent.updatedAt} />
      </TableCell>
      {canWrite && (
        <TableCell>
          <div className="flex justify-end gap-1">
            <Link className={buttonVariants({ size: "sm" })} href={componentUrl}>
              Edit source
            </Link>
            {isPublished && (
              <Button size="sm" variant="ghost" disabled={isUnpublishing} onClick={handleUnpublish}>
                Unpublish
              </Button>
            )}
            <DeleteSharedComponentDialog componentKey={sharedComponent.key} />
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}
