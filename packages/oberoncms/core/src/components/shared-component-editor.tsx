"use client"

import { type Config, type Data, useGetPuck } from "@puckeditor/core"
import { LayersIcon } from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { useMemo, useState, type ReactNode } from "react"

import { useBrowserDraftsReady, useLocalSharedComponent } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import {
  readSharedComponentDraft,
  useSharedComponentSettings,
  withSharedComponentSettings,
} from "../hooks/use-shared-component-settings"
import type { OberonSharedComponentRecord, SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { EditorHistory } from "./editor/header"
import { ResolvedPreview } from "./editor/resolved-preview"
import { EditorWorkspace } from "./editor/workspace"
import { Menu } from "./menu"
import { withSharedEditorComponents } from "./shared-component-render"
import { SharedExposurePanel } from "./shared-exposure-panel"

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
  const editorSession = useMemo(
    () => withSharedEditorComponents(clientConfig, library, ResolvedPreview),
    [clientConfig, library],
  )
  if (!useBrowserDraftsReady()) return null
  return canWrite ? (
    <EditableSharedComponent
      key={sharedComponent.key}
      sharedComponent={sharedComponent}
      library={library}
      returnTo={returnTo}
      session={editorSession}
    />
  ) : (
    <ReadOnlySharedComponent
      sharedComponent={sharedComponent}
      library={library}
      returnTo={returnTo}
      session={editorSession}
    />
  )
}

function ReadOnlySharedComponent({
  sharedComponent,
  library,
  returnTo,
  session,
}: {
  sharedComponent: OberonSharedComponentRecord
  library: SharedComponentLibrary
  returnTo: string | null
  session: ReturnType<typeof withSharedEditorComponents>
}) {
  return (
    <div className="min-h-dvh bg-background">
      <SharedComponentHeader returnTo={returnTo} />
      <p className="m-4 rounded-lg bg-muted p-4 text-sm text-muted-foreground">
        Read-only source. Ask an author with Pages write permission to make changes.
      </p>
      <main className="mx-auto max-w-5xl p-4">
        <ResolvedPreview
          data={session.toEditorData(sharedComponent.data.tree)}
          config={session.config}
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
  returnTo,
  session,
}: Parameters<typeof ReadOnlySharedComponent>[0]) {
  const { publishComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [draft, setDraft] = useLocalSharedComponent(sharedComponent.key)
  const [editorData] = useState(() => {
    const { tree, ...settings } = draft ?? sharedComponent.data
    return withSharedComponentSettings(session.toEditorData(tree), settings)
  })
  const toSharedComponentData = (nextData: Data) =>
    readSharedComponentDraft(session.toStoredData(nextData))

  const onPublish = async (nextData: Data) => {
    await publishComponent({
      key: sharedComponent.key,
      type: "shared",
      data: toSharedComponentData(nextData),
    })
    setDraft(null)
    refresh()
  }

  return (
    <EditorWorkspace
      config={session.config}
      data={editorData}
      metadata={withSharedComponentMetadata(undefined, {
        sharedComponents: library,
        sharedComponentStack: [sharedComponent.key],
      })}
      onChange={(nextData) => setDraft(toSharedComponentData(nextData))}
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
  const { settings, updateSettings } = useSharedComponentSettings()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LayersIcon aria-hidden="true" className="text-primary" />
      <Input
        aria-label="Shared component name"
        className="max-w-sm"
        value={settings.name}
        onChange={(event) => updateSettings({ name: event.currentTarget.value })}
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
