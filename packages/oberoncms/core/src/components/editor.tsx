"use client"

import type { Config, Data } from "@puckeditor/core"
import { toast } from "@tohuhono/ui/toast"
import { useState, useRef } from "react"

import { useClientReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions, useRefresh } from "../hooks/use-oberon"
import type {
  OberonEditorComponent,
  OberonRelease,
  OberonRevisionMeta,
  SharedComponentLibrary,
} from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { pruneSharedExposures } from "../lib/shared-components"
import { Header } from "./editor/header"
import { HistoryPanel } from "./editor/history-panel"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { useSidebarTab, type SidebarTab } from "./editor/sidebar"
import { EditorWorkspace } from "./editor/workspace"

function useEditorLifecycle(component: OberonEditorComponent, config: Config) {
  const { components, revisions, releases } = useOberonActions()
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key())
  const refreshPublished = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.pages.key())
  const refreshStaged = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.releases.key())
  const changed = useRef(0)
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)

  const prepareData = (nextData: Data) =>
    component.type === "shared" ? pruneSharedExposures(nextData, config) : nextData

  const retryRevision = useRef<{ version: number; revisionId: string } | null>(null)
  const save = async (nextData: Data) => {
    const version = changed.current
    const saved = await revisions.save({ componentKey: component.key, data: prepareData(nextData) })
    if (version === changed.current) setLocalData(null)
    retryRevision.current = { version, revisionId: saved.revisionId }
    return saved.revisionId
  }
  const revisionForWrite = (data: Data) =>
    retryRevision.current?.version === changed.current
      ? retryRevision.current.revisionId
      : save(data)
  const onSave = async (nextData: Data) => {
    await save(nextData)
    retryRevision.current = null
    toast({ title: "Saved revision" })
    await refresh()
  }
  const onStage = async (nextData: Data, release: OberonRelease) => {
    const revisionId = await revisionForWrite(nextData)
    try {
      await releases.update({
        id: release.id,
        entries: {
          ...release.entries,
          [component.key]: {
            ...release.entries[component.key],
            publication: { action: "publish", revisionId },
          },
        },
      })
      retryRevision.current = null
      toast({ title: "Updated release" })
    } catch {
      throw new Error("Revision saved. Could not stage it in the Release.")
    } finally {
      await refreshStaged()
    }
  }
  const onPublish = async (nextData: Data) => {
    const revisionId = await revisionForWrite(nextData)
    try {
      await components.publish({ key: component.key, revisionId })
      retryRevision.current = null
      toast({ title: "Successfully published " + (component.path ?? component.key) })
    } catch {
      throw new Error("Revision saved. Could not publish it.")
    } finally {
      await refreshPublished()
    }
  }
  const onUnpublish = async () => {
    await components.unpublish({ key: component.key })
    toast({ title: "Unpublished component" })
    await refreshPublished()
  }
  const [restored, setRestored] = useState<{ data: Data; revisionId: string }>()
  const onRestore = async (revisionId: string) => {
    const saved = await revisions.restore({ componentKey: component.key, revisionId })
    setLocalData(null)
    retryRevision.current = null
    setRestored(saved)
    toast({ title: "Restored revision as new unpublished Revision" })
    await refresh()
  }
  return {
    editorData: restored?.data ?? editorData,
    workspaceKey: restored?.revisionId,
    setLocalData: (data: Data) => {
      changed.current++
      setLocalData(data)
    },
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
  return useClientReady() ? (
    <ComponentEditor
      key={props.component.key}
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
  const {
    editorData,
    workspaceKey,
    setLocalData,
    onSave,
    onStage,
    onPublish,
    onUnpublish,
    onRestore,
  } = useEditorLifecycle(component, config)
  const componentPath = component.path ?? component.key

  return (
    <EditorWorkspace
      key={workspaceKey}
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
