"use client"

import type { Config } from "@puckeditor/core"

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
import {
  INITIAL_DATA,
  type OberonSharedComponentRecord,
  type SharedComponentLibrary,
} from "../lib/dtd"
import { findSharedReferences, sharedComponentEditorUrl } from "../lib/shared-components"
import { Menu } from "./menu"
import { SharedComponentCard } from "./shared-component-card"
import { SharedComponentEditor } from "./shared-component-editor"

export function SharedComponents({
  sharedComponents,
  sharedComponentKey,
  returnTo,
  clientConfig,
}: {
  sharedComponents: OberonSharedComponentRecord[]
  sharedComponentKey: string | null
  returnTo: string | null
  clientConfig: Config
}) {
  const { can } = useOberonActions()
  const { data: canWrite = false } = useSWR("/can/pages/write", () =>
    can({ action: "pages", permission: "write" }),
  )

  const library = useMemo<SharedComponentLibrary>(
    () => Object.fromEntries(sharedComponents.map(({ key, data }) => [key, data])),
    [sharedComponents],
  )
  const sharedComponent = sharedComponentKey
    ? sharedComponents.find(({ key }) => key === sharedComponentKey)
    : undefined

  if (sharedComponent) {
    return (
      <SharedComponentEditor
        sharedComponent={sharedComponent}
        library={library}
        clientConfig={clientConfig}
        returnTo={returnTo}
        canWrite={canWrite}
      />
    )
  }

  return (
    <SharedComponentList
      sharedComponents={sharedComponents}
      library={library}
      returnTo={returnTo}
      canWrite={canWrite}
      sharedComponentUnavailable={sharedComponentKey !== null}
      clientConfig={clientConfig}
    />
  )
}

function SharedComponentList({
  sharedComponents,
  library,
  returnTo,
  canWrite,
  sharedComponentUnavailable,
  clientConfig,
}: {
  sharedComponents: OberonSharedComponentRecord[]
  library: SharedComponentLibrary
  returnTo: string | null
  canWrite: boolean
  sharedComponentUnavailable: boolean
  clientConfig: Config
}) {
  const [search, setSearch] = useState("")
  const query = search.trim().toLocaleLowerCase()
  const filteredComponents = sharedComponents.filter(({ data }) =>
    data.name.toLocaleLowerCase().includes(query),
  )
  const nestedInCounts = new Map<string, number>()
  for (const item of sharedComponents) {
    for (const referencedKey of findSharedReferences(
      item.data.tree,
      clientConfig,
      item.data.defaults,
      library,
    )) {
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
        {sharedComponentUnavailable && (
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
            {filteredComponents.length} component{filteredComponents.length === 1 ? "" : "s"}
          </span>
          <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">
            Published changes update all instances
          </span>
        </div>
        {filteredComponents.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredComponents.map((item) => (
              <SharedComponentCard
                key={item.key}
                sharedComponent={item}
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

function useCreateSharedComponent(returnTo: string | null) {
  const { addComponent } = useOberonActions()
  const { navigate } = useOberonNavigation()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isCreating, startTransition] = useTransition()

  const clearError = () => setError(null)

  const createSharedComponent = () => {
    setError(null)
    startTransition(async () => {
      try {
        const key = `shared-${crypto.randomUUID()}`
        await addComponent({
          key,
          type: "shared",
          data: { name: name.trim(), tree: INITIAL_DATA, exposures: [], defaults: {} },
        })
        navigate(sharedComponentEditorUrl(key, returnTo))
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not create Shared component.")
      }
    })
  }

  return { name, setName, error, clearError, isCreating, createSharedComponent }
}

function CreateSharedComponent({ returnTo }: { returnTo: string | null }) {
  const { name, setName, error, clearError, isCreating, createSharedComponent } =
    useCreateSharedComponent(returnTo)

  return (
    <Dialog onOpenChange={clearError}>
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
          <Button onClick={createSharedComponent} disabled={!name.trim() || isCreating}>
            Create Shared component
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
