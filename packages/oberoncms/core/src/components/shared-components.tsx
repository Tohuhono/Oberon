"use client"

import { type Config } from "@puckeditor/core"
import { LayersIcon } from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { useState } from "react"
import useSWR from "swr"

import { useOberonActions } from "../hooks/use-oberon"
import { type OberonSharedComponentRecord } from "../lib/dtd"
import { countSharedComponentReferences, getSharedComponentTitle } from "../lib/shared-components"
import { Menu } from "./menu"
import { SharedComponentCard } from "./shared-components/card"
import { CreateSharedComponentDialog } from "./shared-components/create-dialog"

function useSharedComponents(sharedComponents: OberonSharedComponentRecord[], config: Config) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/pages/write", () =>
    can({ action: "pages", permission: "write" }),
  )
  const [search, setSearch] = useState("")
  const query = search.trim().toLocaleLowerCase()
  const filteredComponents = sharedComponents.filter(({ key, data }) =>
    getSharedComponentTitle(data, key).toLocaleLowerCase().includes(query),
  )
  const nestedInCounts = countSharedComponentReferences(sharedComponents, config)

  return { canWrite, search, setSearch, filteredComponents, nestedInCounts }
}

function SharedComponentGrid({
  components,
  search,
  canWrite,
  nestedInCounts,
  onClearSearch,
}: {
  components: OberonSharedComponentRecord[]
  search: string
  canWrite: boolean
  nestedInCounts: Map<string, number>
  onClearSearch: () => void
}) {
  if (components.length) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {components.map((item) => (
          <SharedComponentCard
            key={item.key}
            sharedComponent={item}
            canWrite={canWrite}
            nestedInCount={nestedInCounts.get(item.key) ?? 0}
          />
        ))}
      </div>
    )
  }

  if (search) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center">
        <p>No matching Shared components</p>
        <Button className="mt-3" variant="outline" onClick={onClearSearch}>
          Clear search
        </Button>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-dashed p-10 text-center">
      <LayersIcon aria-hidden="true" className="mx-auto mb-2 text-primary" />
      <h2 className="text-lg font-semibold">Start with something worth sharing</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Try a Site header, a call to action or an Article layout.
      </p>
    </div>
  )
}

function SharedComponentsGuide() {
  return (
    <section className="rounded-lg border bg-card p-5">
      <h2 className="font-semibold">How Shared components work</h2>
      <ol className="mt-3 grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
        <li>
          <span className="font-medium text-foreground">1. Author the source.</span> Build a design
          once.
        </li>
        <li>
          <span className="font-medium text-foreground">2. Choose Exposed props.</span> Decide what
          each instance can change.
        </li>
        <li>
          <span className="font-medium text-foreground">3. Publish once.</span> Every instance
          receives the shared update.
        </li>
      </ol>
    </section>
  )
}

export function SharedComponents({
  sharedComponents,
  config,
}: {
  sharedComponents: OberonSharedComponentRecord[]
  config: Config
}) {
  const { canWrite, search, setSearch, filteredComponents, nestedInCounts } = useSharedComponents(
    sharedComponents,
    config,
  )

  return (
    <div className="min-h-dvh bg-background">
      <Menu title="Shared components" />
      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm text-primary">
              <LayersIcon aria-hidden="true" />
              Your design library
            </p>
            <h1 className="text-3xl font-semibold md:text-4xl">Shared components</h1>
            <p className="mt-2 text-sm text-muted-foreground">One source. Every instance.</p>
          </div>
          {canWrite && <CreateSharedComponentDialog />}
        </header>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            aria-label="Search Shared components"
            placeholder="Search Shared components..."
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            className="max-w-sm"
          />
          <span className="text-sm text-muted-foreground">
            {filteredComponents.length} component{filteredComponents.length === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">
            Published changes update all instances
          </span>
        </div>
        <SharedComponentGrid
          components={filteredComponents}
          search={search}
          canWrite={canWrite}
          nestedInCounts={nestedInCounts}
          onClearSearch={() => setSearch("")}
        />
        <SharedComponentsGuide />
      </main>
    </div>
  )
}
