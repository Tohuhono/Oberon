"use client"

import { Render as PuckRender, type Config, type Data } from "@puckeditor/core"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Spinner } from "@tohuhono/ui/spinner"
import { toast } from "@tohuhono/ui/toast"
import { useMemo, useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { reportError, useOberonNavigation, useRefresh } from "../hooks/use-oberon"
import type { OberonClientConfig, OberonEditorComponent, OberonRelease } from "../lib/dtd"
import { rpc } from "../lib/rpc-client"
import { isSharedComponentKey, pruneSharedExposures } from "../lib/shared-components"
import { getTitle } from "../lib/utils"
import { Header } from "./editor/header"
import { HistoryPanel } from "./editor/history-panel"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { useSidebarTab, type SidebarTab } from "./editor/sidebar"
import { EditorWorkspace } from "./editor/workspace"
import { Menu } from "./menu"
import { withSharedComponents } from "./shared-components/render"

function useEditorLifecycle(component: OberonEditorComponent, config: Config) {
  const refresh = useRefresh(rpc.components.key(), rpc.revisions.key())
  const refreshPublished = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.pages.key())
  const refreshStaged = useRefresh(rpc.components.key(), rpc.revisions.key(), rpc.releases.key())
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)
  const [restored, setRestored] = useState<{ data: Data; revisionId: string }>()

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
  const document = useQuery(rpc.components.document.queryOptions({ input: { slug } }))
  const shared = useQuery(rpc.components.shared.queryOptions())
  const componentType = document.data?.type
  const library = shared.data
  const editorConfig = useMemo(
    () =>
      library &&
      withSharedComponents(config, library, PuckRender, {
        mode: "edit",
        componentType,
      }),
    [config, library, componentType],
  )

  if (document.isSuccess && !document.data) return notFound()

  const isLoading = !draftsReady || document.isPending || shared.isPending
  if (isLoading || !document.data || !editorConfig) {
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] bg-card">
        <Menu title={getTitle("edit", slug)} path={isSharedComponentKey(slug) ? undefined : slug} />
        {isLoading && <Spinner />}
      </div>
    )
  }

  return (
    <ComponentEditor
      key={document.data.key}
      component={document.data}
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
          isPending={isPending}
          stageError={stageError}
          resetStage={resetStage}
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
