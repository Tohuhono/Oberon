"use client"

import type { Config, Data } from "@puckeditor/core"
import { useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type { OberonEditorComponent, OberonRevisionMeta, SharedComponentLibrary } from "../lib/dtd"
import { Header } from "./editor/header"
import { RevisionHistoryDialog } from "./editor/revision-history-dialog"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { EditorWorkspace } from "./editor/workspace"

function useEditorLifecycle(component: OberonEditorComponent, config: Config) {
  const { publishComponent, saveRevision, unpublishComponent, restoreRevision } = useOberonActions()
  const { refresh } = useOberonNavigation()
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)

  const onSave = async (nextData: Data) => {
    await saveRevision({ componentKey: component.key, data: nextData })
    setLocalData(null)
    refresh()
  }

  const onPublish = async (nextData: Data) => {
    await publishComponent({ key: component.key, data: nextData })
    setLocalData(null)
    refresh()
  }

  const onUnpublish = async () => {
    await unpublishComponent({ key: component.key })
    refresh()
  }

  const onRestore = async (revisionId: string) => {
    await restoreRevision({ componentKey: component.key, revisionId })
    setLocalData(null)
    refresh()
  }

  return { editorData, setLocalData, onSave, onPublish, onUnpublish, onRestore }
}

export function Editor(props: {
  component: OberonEditorComponent
  revisions: OberonRevisionMeta[]
  config: Config
  sharedComponents: SharedComponentLibrary
  returnTo: string | null
}) {
  return useBrowserDraftsReady() ? (
    <ComponentEditor key={`${props.component.key}:${props.component.revisionId}`} {...props} />
  ) : null
}

function ComponentEditor({
  component,
  revisions,
  config,
  sharedComponents,
  returnTo,
}: Parameters<typeof Editor>[0]) {
  const { editorData, setLocalData, onSave, onPublish, onUnpublish, onRestore } =
    useEditorLifecycle(component, config)
  const componentPath = component.path ?? component.key

  return (
    <EditorWorkspace
      config={config}
      data={editorData}
      metadata={component.type === "shared" ? { sharedComponentStack: [component.key] } : undefined}
      onChange={setLocalData}
      onPublish={onPublish}
      header={
        <Header
          path={componentPath}
          type={component.type}
          isPublished={component.publishedRevisionId !== null}
          returnTo={returnTo}
          historySlot={
            <RevisionHistoryDialog
              path={componentPath}
              latestRevisionId={component.latestRevisionId}
              publishedRevisionId={component.publishedRevisionId}
              revisions={revisions}
              onRestore={onRestore}
            />
          }
          onSave={onSave}
          onPublish={onPublish}
          onUnpublish={onUnpublish}
        />
      }
      fieldsFooter={
        component.type === "shared" ? (
          <SharedExposurePanel />
        ) : (
          <SharedInstancePanel path={componentPath} library={sharedComponents} />
        )
      }
    />
  )
}
