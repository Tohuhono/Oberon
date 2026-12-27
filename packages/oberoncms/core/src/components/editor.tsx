"use client"

import { type Config, type Data } from "@puckeditor/core"
import { Spinner } from "@tohuhono/ui/spinner"
import { toast } from "@tohuhono/ui/toast"
import { useState } from "react"

import {
  useComponentDocument,
  usePublishComponent,
  useRestoreRevision,
  useSaveRevision,
  useUnpublishComponent,
} from "../hooks/use-components"
import { useBrowserDraftsReady, useEditorDraft } from "../hooks/use-local-data"
import { useOberonNavigation } from "../hooks/use-oberon"
import { useStageRelease } from "../hooks/use-releases"
import type { OberonClientConfig, OberonEditorComponent, OberonRelease } from "../lib/dtd"
import { isSharedComponentKey, pruneSharedExposures } from "../lib/shared-components"
import { getTitle } from "../lib/utils"
import { Header } from "./editor/header"
import { HistoryPanel } from "./editor/history-panel"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { useSidebarTab, type SidebarTab } from "./editor/sidebar"
import { EditorWorkspace } from "./editor/workspace"
import { Menu } from "./menu"

function useEditorLifecycle(component: OberonEditorComponent, config: Config) {
  const [editorData, setLocalData] = useEditorDraft(component.key, config, component.data)
  const [restored, setRestored] = useState<{ data: Data; revisionId: string }>()

  const prepareData = (nextData: Data) =>
    component.type === "shared" ? pruneSharedExposures(nextData, config) : nextData

  const save = useSaveRevision({
    onSuccess: () => {
      setLocalData(null)
      toast({ title: "Saved revision" })
    },
  })
  const stage = useStageRelease({
    onSuccess: () => {
      setLocalData(null)
      toast({ title: "Updated release" })
    },
  })
  const publish = usePublishComponent({
    onSuccess: () => {
      setLocalData(null)
      toast({ title: "Successfully published " + (component.path ?? component.key) })
    },
  })
  const unpublish = useUnpublishComponent({
    onSuccess: () => {
      toast({ title: "Unpublished component" })
    },
  })
  const restore = useRestoreRevision({
    onSuccess: (saved) => {
      setLocalData(null)
      setRestored(saved)
      toast({ title: "Restored revision as new unpublished Revision" })
    },
  })

  return {
    editorData: restored?.data ?? editorData,
    workspaceKey: restored?.revisionId,
    isPending:
      save.isPending ||
      stage.isPending ||
      publish.isPending ||
      unpublish.isPending ||
      restore.isPending,
    setLocalData,
    onSave: (nextData: Data) =>
      save.mutate({ componentKey: component.key, data: prepareData(nextData) }),
    onStage: (nextData: Data, release: OberonRelease, options?: { onSuccess?: () => void }) =>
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

export function Editor({
  config,
  slug,
  returnTo,
}: {
  config: OberonClientConfig
  slug: string
  returnTo: string | null
}) {
  const { notFound } = useOberonNavigation()
  const { activeTab, setActiveTab } = useSidebarTab()
  const draftsReady = useBrowserDraftsReady()
  const {
    component,
    config: editorConfig,
    isPending,
    isNotFound,
  } = useComponentDocument({ slug, config, mode: "edit" })

  if (isNotFound) return notFound()

  const isLoading = !draftsReady || isPending
  if (isLoading || !component || !editorConfig) {
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] bg-card">
        <Menu title={getTitle("edit", slug)} path={isSharedComponentKey(slug) ? undefined : slug} />
        {isLoading && <Spinner />}
      </div>
    )
  }

  return (
    <ComponentEditor
      key={component.key}
      component={component}
      config={editorConfig}
      returnTo={returnTo}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
    />
  )
}

function ComponentEditor({
  component,
  config,
  returnTo,
  activeTab,
  setActiveTab,
}: {
  component: OberonEditorComponent
  config: Config
  returnTo: string | null
  activeTab: SidebarTab
  setActiveTab: (tab: SidebarTab) => void
}) {
  const {
    editorData,
    workspaceKey,
    isPending,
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
          <SharedInstancePanel path={componentPath} />
        )
      }
      historyContent={
        <HistoryPanel
          componentKey={component.key}
          path={componentPath}
          latestRevisionId={component.latestRevisionId}
          publishedRevisionId={component.publishedRevisionId}
          isPending={isPending}
          onRestore={onRestore}
        />
      }
    />
  )
}
