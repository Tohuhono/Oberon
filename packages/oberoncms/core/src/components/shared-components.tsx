"use client"

import { Table, TableBody, TableHead, TableHeader, TableRow } from "@tohuhono/ui/table"
import useSWR from "swr"

import { useOberonActions } from "../hooks/use-oberon"
import { type OberonSharedComponentRecord } from "../lib/dtd"
import { CreateSharedComponentDialog } from "./shared-components/create-dialog"
import { SharedComponentRow } from "./shared-components/row"

export function SharedComponents({
  sharedComponents,
}: {
  sharedComponents: OberonSharedComponentRecord[]
}) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/pages/write", () =>
    can({ action: "pages", permission: "write" }),
  )

  return (
    <main className="not-prose space-y-4" aria-labelledby="shared-components-title">
      <h1 id="shared-components-title" className="sr-only">
        Shared components
      </h1>
      {canWrite && (
        <div className="flex justify-end">
          <CreateSharedComponentDialog />
        </div>
      )}

      {sharedComponents.length ? (
        <Table aria-labelledby="shared-components-title">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Name</TableHead>
              <TableHead scope="col">Status</TableHead>
              <TableHead scope="col">Updated</TableHead>
              {canWrite && (
                <TableHead scope="col" className="text-right">
                  Actions
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sharedComponents.map((component) => (
              <SharedComponentRow
                key={component.key}
                sharedComponent={component}
                canWrite={canWrite}
              />
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">No Shared components yet.</p>
      )}
    </main>
  )
}
