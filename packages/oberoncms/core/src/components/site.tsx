"use client"

import { useQuery, useMutation } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { Grid, GridHeading } from "@tohuhono/ui/grid"
import { ScrollArea } from "@tohuhono/ui/scroll-area"
import { Table } from "@tohuhono/ui/table"
import { Fragment, useEffect, useRef, useState } from "react"

import { useRefresh, useCan } from "../hooks/use-oberon"
import { type MigrationResult, type TransformResult } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { QueryStatus } from "./query-status"

function useMigration() {
  const refresh = useRefresh(rpc.site.config.key(), rpc.components.key(), rpc.revisions.key())
  const [results, setResults] = useState<TransformResult[]>()
  const [summary, setSummary] = useState<MigrationResult>()

  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (results || summary) {
      scrollRef.current?.scrollIntoView()
    }
  }, [results, summary])

  const migration = useMutation({
    mutationFn: async () => {
      setResults([])
      setSummary(undefined)
      const stream = await rpc.site.migrate.call()
      for await (const result of stream) {
        if (result.type === "transform") setResults((previous) => [...(previous ?? []), result])
        else setSummary(result)
      }
    },
    onSuccess: refresh,
  })
  return { summary, scrollRef, results, migration }
}

export function Site() {
  const { summary, scrollRef, results, migration } = useMigration()
  const config = useQuery(rpc.site.config.queryOptions())
  const canWrite = useCan({ action: "site", permission: "write" })
  if (!config.isSuccess) return <QueryStatus query={config} />
  const { plugins, version: coreVersion, pendingMigrations } = config.data
  const migrateDisabled = !canWrite || !pendingMigrations || migration.isPending
  return (
    <>
      <h2>Scheduled events</h2>
      <p className="text-muted-foreground">Scheduling not enabled</p>
      <h2>Pending Migrations</h2>
      <Grid className="grid-cols-[1fr_auto]">
        {pendingMigrations ? (
          <div>{`Components: ${pendingMigrations.join(", ")}`}</div>
        ) : (
          <div className="text-green-800">No pending migrations</div>
        )}

        <Button onClick={() => migration.mutate()} disabled={migrateDisabled}>
          Run migrations
        </Button>
      </Grid>
      {migration.error && <p role="alert">{migration.error.message}</p>}
      {results && (
        <div className="pt-2">
          <ScrollArea className="h-64 rounded-md border px-5">
            <Table className="grid-cols-[1fr_auto] gap-0">
              {results.map(({ key, status }) => (
                <Fragment key={key}>
                  <div>{key}</div>
                  {status === "success" ? (
                    <div className="text-green-800">{status}</div>
                  ) : (
                    <div className="text-red-700">{status}</div>
                  )}
                </Fragment>
              ))}
            </Table>
            <h4>
              {summary &&
                `Successfully migrated ${summary.success.length} of ${summary.total} pages with ${summary.error.length} errors`}
            </h4>
            <div ref={scrollRef} />
          </ScrollArea>
        </div>
      )}

      <h2>Installed Packages</h2>
      <Grid className="grid-cols-[1fr_auto]">
        <GridHeading>Core</GridHeading>
        <GridHeading>Version</GridHeading>

        <div>@oberoncms/core</div>
        <div>{coreVersion}</div>
        <GridHeading className="col-span-2">Plugins</GridHeading>

        {plugins.map(({ name, disabled, version }) => (
          <Fragment key={name}>
            <div className={disabled ? "font-light" : ""}>
              {name} {disabled && " (disabled)"}
            </div>
            <div>{version}</div>
          </Fragment>
        ))}
      </Grid>
    </>
  )
}
