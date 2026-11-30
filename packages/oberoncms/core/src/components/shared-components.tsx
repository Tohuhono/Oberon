"use client"

import { Render as PuckRender, type Config } from "@puckeditor/core"

import "@puckeditor/core/puck.css"
import { LayersIcon } from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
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
import { Input } from "@tohuhono/ui/input"
import { useMemo, useState, useTransition } from "react"
import useSWR from "swr"

import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import { INITIAL_DATA, type OberonSharedComponentRecord } from "../lib/dtd"
import { findSharedReferences, sourceEditorUrl } from "../lib/shared-components"
import { Menu } from "./menu"
import { SharedComponentCard } from "./shared-component-card"
import { withSharedComponent } from "./shared-component-render"
import { SharedSourceEditor } from "./shared-source-editor"

export function SharedComponents({
  sources,
  sourceKey,
  returnTo,
  clientConfig,
}: {
  sources: OberonSharedComponentRecord[]
  sourceKey: string | null
  returnTo: string | null
  clientConfig: Config
}) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/pages/write", () =>
    can({ action: "pages", permission: "write" }),
  )

  const library = useMemo(
    () => Object.fromEntries(sources.map(({ key, data }) => [key, data])),
    [sources],
  )
  const source = sourceKey ? sources.find(({ key }) => key === sourceKey) : undefined

  if (source) {
    return (
      <SharedSourceEditor
        source={source}
        library={library}
        clientConfig={clientConfig}
        returnTo={returnTo}
        canWrite={canWrite}
      />
    )
  }

  return (
    <SharedComponentLibrary
      sources={sources}
      returnTo={returnTo}
      canWrite={canWrite}
      sourceUnavailable={sourceKey !== null}
      config={withSharedComponent(clientConfig, PuckRender, library)}
    />
  )
}

function SharedComponentLibrary({
  sources,
  returnTo,
  canWrite,
  sourceUnavailable,
  config,
}: {
  sources: OberonSharedComponentRecord[]
  returnTo: string | null
  canWrite: boolean
  sourceUnavailable: boolean
  config: Config
}) {
  const [search, setSearch] = useState("")
  const query = search.trim().toLocaleLowerCase()
  const filteredSources = sources.filter(({ data }) =>
    data.name.toLocaleLowerCase().includes(query),
  )
  const nestedInCounts = new Map<string, number>()
  for (const item of sources) {
    for (const referencedKey of findSharedReferences(item.data.tree, config, item.data.defaults)) {
      if (referencedKey !== item.key) {
        nestedInCounts.set(referencedKey, (nestedInCounts.get(referencedKey) ?? 0) + 1)
      }
    }
  }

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
          {canWrite && <CreateSharedComponent returnTo={returnTo} />}
        </header>
        {sourceUnavailable && (
          <p
            role="alert"
            className="rounded border border-destructive/20 bg-destructive/10 p-3 text-sm"
          >
            This Shared component source is no longer available.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Input
            aria-label="Search Shared components"
            placeholder="Search Shared components..."
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            className="max-w-sm"
          />
          <span className="text-sm text-muted-foreground">
            {filteredSources.length} component{filteredSources.length === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">
            Published changes update all instances
          </span>
        </div>
        {filteredSources.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSources.map((item) => (
              <SharedComponentCard
                key={item.key}
                source={item}
                canWrite={canWrite}
                nestedInCount={nestedInCounts.get(item.key) ?? 0}
              />
            ))}
          </div>
        ) : search ? (
          <div className="rounded-lg border border-dashed p-10 text-center">
            <p>No matching Shared components</p>
            <Button className="mt-3" variant="outline" onClick={() => setSearch("")}>
              Clear search
            </Button>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-10 text-center">
            <LayersIcon aria-hidden="true" className="mx-auto mb-2 text-primary" />
            <h2 className="text-lg font-semibold">Start with something worth sharing</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Try a Site header, a call to action or an Article layout.
            </p>
          </div>
        )}
        <section className="rounded-lg border bg-card p-5">
          <h2 className="font-semibold">How Shared components work</h2>
          <ol className="mt-3 grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
            <li>
              <span className="font-medium text-foreground">1. Author the source.</span> Build a
              design once.
            </li>
            <li>
              <span className="font-medium text-foreground">2. Choose Exposed props.</span> Decide
              what each instance can change.
            </li>
            <li>
              <span className="font-medium text-foreground">3. Publish once.</span> Every instance
              receives the shared update.
            </li>
          </ol>
        </section>
      </main>
    </div>
  )
}

function CreateSharedComponent({ returnTo }: { returnTo: string | null }) {
  const { addComponent } = useOberonActions()
  const { navigate } = useOberonNavigation()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isCreating, startTransition] = useTransition()

  const createSource = () => {
    setError(null)
    startTransition(async () => {
      try {
        const key = `shared-${crypto.randomUUID()}`
        await addComponent({
          key,
          type: "shared",
          data: { name: name.trim(), tree: INITIAL_DATA, exposures: [], defaults: {} },
        })
        navigate(sourceEditorUrl(key, returnTo))
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not create Shared component.")
      }
    })
  }

  return (
    <Dialog onOpenChange={() => setError(null)}>
      <DialogTrigger render={<Button />}>+ New Shared component</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Shared component</DialogTitle>
          <DialogDescription>Choose a name for this source.</DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Shared component name"
          placeholder="For example, Site header"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={createSource} disabled={!name.trim() || isCreating}>
            Create Shared component
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
