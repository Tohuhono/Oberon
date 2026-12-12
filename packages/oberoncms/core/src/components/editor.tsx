"use client"

import type { Config, Data } from "@puckeditor/core"
import { toast } from "@tohuhono/ui/toast"
import { useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions, useOberonNavigation } from "../hooks/use-oberon"
import {
  PagePathSchema,
  type OberonEditorComponent,
  type OberonRelease,
  type OberonReleaseEntry,
  type OberonRevisionMeta,
  type SharedComponentLibrary,
} from "../lib/dtd"
import { Header } from "./editor/header"
import { HistoryPanel } from "./editor/history-panel"
import { PagePathPanel } from "./editor/page-path-panel"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { useSidebarTab, type SidebarTab } from "./editor/sidebar"
import { EditorWorkspace } from "./editor/workspace"

function usePendingPath(componentKey: string, currentPath: string | undefined) {
  const [state, setState] = useState<{
    componentKey: string
    currentPath: string | undefined
    value: string
    error: string | null
  }>(() => ({
    componentKey,
    currentPath,
    value: currentPath ?? "",
    error: null,
  }))

  const isSynced = state.componentKey === componentKey && state.currentPath === currentPath
  const pendingPath = isSynced ? state.value : (currentPath ?? "")
  const pathError = isSynced ? state.error : null

  const setPendingPath = (value: string) =>
    setState({ componentKey, currentPath, value, error: null })

  const setPathError = (error: string | null) =>
    setState({ componentKey, currentPath, value: pendingPath, error })

  const resetPendingPath = (nextPath: string) =>
    setState({ componentKey, currentPath: nextPath, value: nextPath, error: null })

  return { pendingPath, pathError, setPendingPath, setPathError, resetPendingPath }
}

function useEditorLifecycle({
  component,
  config,
  pendingPath,
  setPathError,
  resetPendingPath,
  setActiveTab,
}: {
  component: OberonEditorComponent
  config: Config
  pendingPath: string
  setPathError: (error: string | null) => void
  resetPendingPath: (nextPath: string) => void
  setActiveTab: (tab: SidebarTab) => void
}) {
  const {
    publishComponent,
    saveRevision,
    unpublishComponent,
    restoreRevision,
    renamePage,
    updateRelease,
  } = useOberonActions()
  const { navigate, refresh } = useOberonNavigation()
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)

  const hasPendingPathChange =
    component.type === "page" && Boolean(component.path) && pendingPath !== component.path

  const validatePendingPath = () => {
    if (!hasPendingPathChange) {
      setPathError(null)
      return true
    }
    const parsed = PagePathSchema.safeParse(pendingPath)
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Invalid page path"
      setPathError(message)
      setActiveTab("fields")
      toast({ variant: "destructive", title: message })
      return false
    }
    setPathError(null)
    return true
  }

  const onSave = async (nextData: Data) => {
    await saveRevision({ componentKey: component.key, data: nextData })
    setLocalData(null)
    refresh()
  }

  const onStage = async (nextData: Data, release: OberonRelease) => {
    if (!validatePendingPath()) {
      throw new Error("Invalid page path")
    }
    const saved = await saveRevision({ componentKey: component.key, data: nextData })
    const stagedPath = hasPendingPathChange ? pendingPath : release.entries[component.key]?.path
    const entry: OberonReleaseEntry = {
      publication: { action: "publish", revisionId: saved.revisionId },
      ...(stagedPath ? { path: stagedPath } : {}),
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
    if (!validatePendingPath()) return
    const currentPath = component.path
    if (hasPendingPathChange && currentPath) {
      try {
        await renamePage({ oldPath: currentPath, newPath: pendingPath })
      } catch (cause) {
        setPathError(cause instanceof Error ? cause.message : "Could not rename page")
        setActiveTab("fields")
        return
      }
    }
    await publishComponent({ key: component.key, data: nextData })
    setLocalData(null)
    if (hasPendingPathChange) {
      resetPendingPath(pendingPath)
      navigate(`/cms/edit${pendingPath}`)
      return
    }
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
  const { pendingPath, pathError, setPendingPath, setPathError, resetPendingPath } = usePendingPath(
    props.component.key,
    props.component.path,
  )
  return useBrowserDraftsReady() ? (
    <ComponentEditor
      key={`${props.component.key}:${props.component.revisionId}`}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      pendingPath={pendingPath}
      pathError={pathError}
      setPendingPath={setPendingPath}
      setPathError={setPathError}
      resetPendingPath={resetPendingPath}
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
  pendingPath,
  pathError,
  setPendingPath,
  setPathError,
  resetPendingPath,
}: Parameters<typeof Editor>[0] & {
  activeTab: SidebarTab
  setActiveTab: (tab: SidebarTab) => void
  pendingPath: string
  pathError: string | null
  setPendingPath: (nextPath: string) => void
  setPathError: (error: string | null) => void
  resetPendingPath: (nextPath: string) => void
}) {
  const { editorData, setLocalData, onSave, onStage, onPublish, onUnpublish, onRestore } =
    useEditorLifecycle({
      component,
      config,
      pendingPath,
      setPathError,
      resetPendingPath,
      setActiveTab,
    })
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
          <>
            {component.path && (
              <PagePathPanel
                currentPath={component.path}
                pendingPath={pendingPath}
                error={pathError}
                onChange={setPendingPath}
              />
            )}
            <SharedInstancePanel path={componentPath} library={sharedComponents} />
          </>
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
