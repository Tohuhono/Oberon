"use client"

import type { Config, Data } from "@puckeditor/core"
import { useMutation } from "@tanstack/react-query"
import { toast } from "@tohuhono/ui/toast"
import { useMemo, useState } from "react"

import { useBrowserDraftsReady, useEditorDraft } from "../hooks/use-local-data"
import { reportError, useRefresh } from "../hooks/use-oberon"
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
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key())
  const refreshPublished = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.pages.key())
  const refreshStaged = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.releases.key())
  const [editorData, setLocalData] = useEditorDraft(component.key, config, component.data)
  const [restored, setRestored] = useState<{ data: Data; revisionId: string }>()
  const metadata = useMemo(
    () => (component.type === "shared" ? { sharedComponentStack: [component.key] } : undefined),
    [component.key, component.type],
  )

  const prepareData = (nextData: Data) =>
    component.type === "shared" ? pruneSharedExposures(nextData, config) : nextData

  const save = useMutation(
    rpc.revisions.save.mutationOptions({
      onSuccess: () => {
        setLocalData(null)
        toast({ title: "Saved revision" })
        return refresh()
      },
      onError: reportError,
    }),
  )
  const stage = useMutation(
    rpc.releases.stage.mutationOptions({
      onSuccess: () => {
        setLocalData(null)
        toast({ title: "Updated release" })
        return refreshStaged()
      },
    }),
  )
  const publish = useMutation(
    rpc.components.publish.mutationOptions({
      onSuccess: () => {
        setLocalData(null)
        toast({ title: "Successfully published " + (component.path ?? component.key) })
        return refreshPublished()
      },
      onError: reportError,
    }),
  )
  const unpublish = useMutation(
    rpc.components.unpublish.mutationOptions({
      onSuccess: () => {
        toast({ title: "Unpublished component" })
        return refreshPublished()
      },
      onError: reportError,
    }),
  )
  const restore = useMutation(
    rpc.revisions.restore.mutationOptions({
      onSuccess: (saved) => {
        setLocalData(null)
        setRestored(saved)
        toast({ title: "Restored revision as new unpublished Revision" })
        return refresh()
      },
      onError: reportError,
    }),
  )

  return {
    editorData: restored?.data ?? editorData,
    metadata,
    workspaceKey: restored?.revisionId,
    isPending:
      save.isPending ||
      stage.isPending ||
      publish.isPending ||
      unpublish.isPending ||
      restore.isPending,
    stageError: stage.error,
    resetStage: stage.reset,
    setLocalData,
    onSave: (nextData: Data) =>
      save.mutate({ componentKey: component.key, data: prepareData(nextData) }),
    onStage: (
      nextData: Data,
      release: OberonRelease,
      options?: { onSuccess?: () => void; onError?: (error: Error) => void },
    ) =>
      stage.mutate(
        { id: release.id, componentKey: component.key, data: prepareData(nextData) },
        options,
      ),
    onPublish: (nextData: Data) =>
      publish.mutate({ key: component.key, data: prepareData(nextData) }),
    onUnpublish: () => unpublish.mutate({ key: component.key }),
    onRestore: (revisionId: string) => restore.mutate({ componentKey: component.key, revisionId }),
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
    metadata,
    workspaceKey,
    isPending,
    stageError,
    resetStage,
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
      metadata={metadata}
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
          isPending={isPending}
          stageError={stageError}
          resetStage={resetStage}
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
          isPending={isPending}
          onRestore={onRestore}
        />
      }
    />
  )
}
