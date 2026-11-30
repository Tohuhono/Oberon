"use client"

import { type Config, type Data, useGetPuck } from "@puckeditor/core"
import { LayersIcon } from "@radix-ui/react-icons"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { useLocalStorage } from "@tohuhono/utils/use-local-storage"
import { useMemo, useState, type ReactNode } from "react"

import { useBrowserDraftsReady } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import {
  readSourceDraft,
  useSharedSourceSettings,
  withSourceSettings,
} from "../hooks/use-shared-source-settings"
import type { OberonSharedComponentRecord, SharedComponentData } from "../lib/dtd"
import { EditorHistory } from "./editor/header"
import { ResolvedPreview } from "./editor/resolved-preview"
import { EditorWorkspace } from "./editor/workspace"
import { Menu } from "./menu"
import { withSharedEditorComponents } from "./shared-component-render"
import { SharedExposurePanel } from "./shared-exposure-panel"

function SharedSourceHeader({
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

export function SharedSourceEditor({
  source,
  library,
  clientConfig,
  returnTo,
  canWrite,
}: {
  source: OberonSharedComponentRecord
  library: Record<string, SharedComponentData>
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
    <EditableSharedSource
      key={source.key}
      source={source}
      library={library}
      returnTo={returnTo}
      session={editorSession}
    />
  ) : (
    <ReadOnlySharedSource
      source={source}
      library={library}
      returnTo={returnTo}
      session={editorSession}
    />
  )
}

function ReadOnlySharedSource({
  source,
  library,
  returnTo,
  session,
}: {
  source: OberonSharedComponentRecord
  library: Record<string, SharedComponentData>
  returnTo: string | null
  session: ReturnType<typeof withSharedEditorComponents>
}) {
  return (
    <div className="min-h-dvh bg-background">
      <SharedSourceHeader returnTo={returnTo} />
      <p className="m-4 rounded-lg bg-muted p-4 text-sm text-muted-foreground">
        Read-only source. Ask an author with Pages write permission to make changes.
      </p>
      <main className="mx-auto max-w-5xl p-4">
        <ResolvedPreview
          data={session.toEditorData(source.data.tree)}
          config={session.config}
          metadata={{
            sharedComponents: library,
            sharedComponentStack: [source.key],
            showUnavailableSharedContent: true,
          }}
        />
      </main>
    </div>
  )
}

function EditableSharedSource({
  source,
  library,
  returnTo,
  session,
}: Parameters<typeof ReadOnlySharedSource>[0]) {
  const { publishComponent } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [draft, setDraft] = useLocalStorage<SharedComponentData>(`shared:${source.key}`)
  const [editorData] = useState(() => {
    const { tree, ...settings } = draft?.tree ? draft : source.data
    return withSourceSettings(session.toEditorData(tree), settings)
  })
  const toSourceData = (nextData: Data) => readSourceDraft(session.toStoredData(nextData))

  const onPublish = async (nextData: Data) => {
    await publishComponent({ key: source.key, type: "shared", data: toSourceData(nextData) })
    setDraft(null)
    refresh()
  }

  return (
    <EditorWorkspace
      config={session.config}
      data={editorData}
      metadata={{ sharedComponents: library, sharedComponentStack: [source.key] }}
      onChange={(nextData) => setDraft(toSourceData(nextData))}
      onPublish={onPublish}
      header={<SharedSourceControls returnTo={returnTo} onPublish={onPublish} />}
      fieldsFooter={<SharedExposurePanel />}
    />
  )
}

function SharedSourceControls({
  returnTo,
  onPublish,
}: {
  returnTo: string | null
  onPublish: (data: Data) => Promise<void>
}) {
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

  return (
    <>
      <SharedSourceHeader returnTo={returnTo}>
        <EditorHistory />
        <Button size="sm" onClick={publish} disabled={isPublishing}>
          Publish source
        </Button>
      </SharedSourceHeader>
      <div className="border-b bg-card px-4 py-2">
        <SourceName />
        {publishError && (
          <p role="alert" className="p-2 text-sm text-destructive">
            {publishError}
          </p>
        )}
      </div>
    </>
  )
}

function SourceName() {
  const { settings, updateSettings } = useSharedSourceSettings()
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
