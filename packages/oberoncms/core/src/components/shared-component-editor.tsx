"use client"

import { createUsePuck, type Config, type Data, useGetPuck } from "@puckeditor/core"
import { LayersIcon } from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { useMemo, useState, type ReactNode } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonSharedComponentRecord, SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { EditorHistory } from "./editor/header"
import { ResolvedPreview } from "./editor/resolved-preview"
import { EditorWorkspace } from "./editor/workspace"
import { Menu } from "./menu"
import { withSharedComponents } from "./shared-component-render"
import { SharedExposurePanel } from "./shared-exposure-panel"

const usePuck = createUsePuck()

function SharedComponentHeader({
  returnTo,
  children,
}: {
  returnTo: string | null
  children?: ReactNode
}) {
  const { navigate } = useOberonNavigation()

  return (
    <Menu title="Shared component source">
      <Button variant="outline" size="sm" onClick={() => navigate(returnTo ?? "/cms/library")}>
        {returnTo ? "Back to Page" : "Back to library"}
      </Button>
      {children}
    </Menu>
  )
}

export function SharedComponentEditor({
  sharedComponent,
  library,
  clientConfig,
  returnTo,
  canWrite,
}: {
  sharedComponent: OberonSharedComponentRecord
  library: SharedComponentLibrary
  clientConfig: Config
  returnTo: string | null
  canWrite: boolean
}) {
  if (!useBrowserDraftsReady()) return null
  return canWrite ? (
    <EditableSharedComponent
      key={sharedComponent.key}
      sharedComponent={sharedComponent}
      library={library}
      clientConfig={clientConfig}
      returnTo={returnTo}
    />
  ) : (
    <ReadOnlySharedComponent
      sharedComponent={sharedComponent}
      library={library}
      clientConfig={clientConfig}
      returnTo={returnTo}
    />
  )
}

function ReadOnlySharedComponent({
  sharedComponent,
  library,
  clientConfig,
  returnTo,
}: {
  sharedComponent: OberonSharedComponentRecord
  library: SharedComponentLibrary
  clientConfig: Config
  returnTo: string | null
}) {
  const renderConfig = useMemo(
    () =>
      withSharedComponents(clientConfig, library, ResolvedPreview, { data: sharedComponent.data }),
    [clientConfig, library, sharedComponent.data],
  )

  return (
    <div className="min-h-dvh bg-background">
      <SharedComponentHeader returnTo={returnTo} />
      <p className="m-4 rounded-lg bg-muted p-4 text-sm text-muted-foreground">
        Read-only source. Ask an author with Pages write permission to make changes.
      </p>
      <main className="mx-auto max-w-5xl p-4">
        <ResolvedPreview
          data={sharedComponent.data}
          config={renderConfig}
          metadata={withSharedComponentMetadata(undefined, {
            sharedComponents: library,
            sharedComponentStack: [sharedComponent.key],
            showUnavailableSharedContent: true,
          })}
        />
      </main>
    </div>
  )
}

function EditableSharedComponent({
  sharedComponent,
  library,
  clientConfig,
  returnTo,
}: Parameters<typeof ReadOnlySharedComponent>[0]) {
  const { publishComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [draft, setDraft] = useLocalData(sharedComponent.key, clientConfig)
  const [editorData] = useState(() => draft ?? sharedComponent.data)
  const editorConfig = useMemo(
    () => withSharedComponents(clientConfig, library, ResolvedPreview, { data: editorData }),
    [clientConfig, library, editorData],
  )

  const onPublish = async (nextData: Data) => {
    await publishComponent({
      key: sharedComponent.key,
      type: "shared",
      data: nextData,
    })
    setDraft(null)
    refresh()
  }

  return (
    <EditorWorkspace
      config={editorConfig}
      data={editorData}
      metadata={withSharedComponentMetadata(undefined, {
        sharedComponents: library,
        sharedComponentStack: [sharedComponent.key],
      })}
      onChange={setDraft}
      onPublish={onPublish}
      header={<SharedComponentControls returnTo={returnTo} onPublish={onPublish} />}
      fieldsFooter={<SharedExposurePanel />}
    />
  )
}

function usePublishSharedComponent(onPublish: (data: Data) => Promise<void>) {
  const getPuck = useGetPuck()
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const publish = async () => {
    setIsPublishing(true)
    setPublishError(null)
    try {
      await onPublish(getPuck().appState.data)
    } catch (error) {
      setPublishError(
        error instanceof Error ? error.message : "Could not publish Shared component.",
      )
    } finally {
      setIsPublishing(false)
    }
  }

  return { isPublishing, publishError, publish }
}

function SharedComponentControls({
  returnTo,
  onPublish,
}: {
  returnTo: string | null
  onPublish: (data: Data) => Promise<void>
}) {
  const { isPublishing, publishError, publish } = usePublishSharedComponent(onPublish)

  return (
    <>
      <SharedComponentHeader returnTo={returnTo}>
        <EditorHistory />
        <Button size="sm" onClick={publish} disabled={isPublishing}>
          Publish source
        </Button>
      </SharedComponentHeader>
      <div className="border-b bg-card px-4 py-2">
        <SharedComponentName />
        {publishError && (
          <p role="alert" className="p-2 text-sm text-destructive">
            {publishError}
          </p>
        )}
      </div>
    </>
  )
}

function SharedComponentName() {
  const root = usePuck((state) => state.appState.data.root)
  const dispatch = usePuck((state) => state.dispatch)
  const title = typeof root.props?.title === "string" ? root.props.title : ""

  return (
    <div className="flex flex-wrap items-center gap-2">
      <LayersIcon aria-hidden="true" className="text-primary" />
      <Input
        aria-label="Shared component name"
        className="max-w-sm"
        value={title}
        onChange={(event) =>
          dispatch({
            type: "replaceRoot",
            root: { ...root, props: { ...root.props, title: event.currentTarget.value } },
            recordHistory: true,
          })
        }
      />
      <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-xs">
        Source
      </span>
      <p className="text-xs text-muted-foreground">
        Local draft. Publish to update every instance.
      </p>
    </div>
  )
}
