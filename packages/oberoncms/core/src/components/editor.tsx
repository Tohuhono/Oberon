"use client"

import type { Config, Data } from "@puckeditor/core"
import { useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import type {
  OberonEditorComponent,
  OberonRelease,
  OberonReleaseEntry,
  OberonRevisionMeta,
  SharedComponentLibrary,
} from "../lib/dtd"
import { pruneSharedExposures } from "../lib/shared-components"
import { Header } from "./editor/header"
import { HistoryPanel } from "./editor/history-panel"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { useSidebarTab, type SidebarTab } from "./editor/sidebar"
import { EditorWorkspace } from "./editor/workspace"

function useEditorLifecycle(component: OberonEditorComponent, config: Config) {
  const { publishComponent, saveRevision, unpublishComponent, restoreRevision, updateRelease } =
    useOberonActions()
  const { refresh } = useOberonNavigation()
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)

  const prepareData = (nextData: Data) =>
    component.type === "shared" ? pruneSharedExposures(nextData, config) : nextData

  const onSave = async (nextData: Data) => {
    await saveRevision({ componentKey: component.key, data: prepareData(nextData) })
    setLocalData(null)
    refresh()
  }

  const onStage = async (nextData: Data, release: OberonRelease) => {
    const saved = await saveRevision({ componentKey: component.key, data: prepareData(nextData) })
    const entry: OberonReleaseEntry = {
      ...release.entries[component.key],
      publication: { action: "publish", revisionId: saved.revisionId },
    }
    await updateRelease({
      id: release.id,
      entries: {
        ...release.entries,
        [component.key]: entry,
      },
    })
    setLocalData(null)
    refresh()
  }

  const onPublish = async (nextData: Data) => {
    await publishComponent({ key: component.key, data: prepareData(nextData) })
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

  return {
    editorData,
    setLocalData,
    onSave,
    onStage,
    onPublish,
    onUnpublish,
    onRestore,
  }
}

export function Editor(props: {
  component: OberonEditorComponent
  revisions: OberonRevisionMeta[]
  releases: OberonRelease[]
  config: Config
  sharedComponents: SharedComponentLibrary
  returnTo: string | null
}) {
  const { activeTab, setActiveTab } = useSidebarTab()
  return useBrowserDraftsReady() ? (
    <ComponentEditor
      key={`${props.component.key}:${props.component.revisionId}`}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      {...props}
    />
  ) : null
}

function ComponentEditor({
  component,
  revisions,
  releases,
  config,
  sharedComponents,
  returnTo,
  activeTab,
  setActiveTab,
}: Parameters<typeof Editor>[0] & {
  activeTab: SidebarTab
  setActiveTab: (tab: SidebarTab) => void
}) {
  const { editorData, setLocalData, onSave, onStage, onPublish, onUnpublish, onRestore } =
    useEditorLifecycle(component, config)
  const componentPath = component.path ?? component.key

  return (
    <EditorWorkspace
      config={config}
      data={editorData}
      metadata={component.type === "shared" ? { sharedComponentStack: [component.key] } : undefined}
      onChange={setLocalData}
      onPublish={onPublish}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      header={
        <Header
          componentKey={component.key}
          path={componentPath}
          type={component.type}
          isPublished={component.publishedRevisionId !== null}
          releases={releases}
          returnTo={returnTo}
          onSave={onSave}
          onStage={onStage}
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
      historyContent={
        <HistoryPanel
          path={componentPath}
          latestRevisionId={component.latestRevisionId}
          publishedRevisionId={component.publishedRevisionId}
          revisions={revisions}
          onRestore={onRestore}
        />
      }
    />
  )
}
