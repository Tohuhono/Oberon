"use client"

import "@puckeditor/core/puck.css"
import {
  Puck,
  type Config,
  type Data,
  type Metadata,
  type OnAction,
  type Plugin,
} from "@puckeditor/core"
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from "react"

import { Preview, PreviewHeading, useViewPort } from "./preview"
import { PreviewIframe, type PreviewMode } from "./preview-iframe"
import {
  Drawer,
  DrawerItem,
  Sidebar,
  SidebarHeading,
  SidebarTabs,
  type SidebarTab,
} from "./sidebar"

const PreviewModeContext = createContext<PreviewMode>("follow")

function EditorIframe({
  children,
  document: iframeDocument,
}: PropsWithChildren<{ document?: Document }>) {
  const previewMode = useContext(PreviewModeContext)

  return (
    <PreviewIframe iframeDocument={iframeDocument} previewMode={previewMode}>
      {children}
    </PreviewIframe>
  )
}

const editorOverrides = {
  drawer: Drawer,
  drawerItem: DrawerItem,
  iframe: EditorIframe,
}

// PuckProvider falls back to `plugins || []`, creating a new array on prop updates and remounting slot subtrees.
const editorPlugins: Plugin[] = []

function useEditorWorkspace(setActiveTab: (tab: SidebarTab) => void) {
  const { currentViewport, setCurrentViewport } = useViewPort()
  const [previewMode, setPreviewMode] = useState<PreviewMode>("follow")
  const handleAction = useCallback<OnAction>(
    (action) => {
      if (action.type === "insert") {
        setActiveTab("fields")
      }
    },
    [setActiveTab],
  )

  return {
    currentViewport,
    setCurrentViewport,
    previewMode,
    setPreviewMode,
    handleAction,
  }
}

export function EditorWorkspace({
  config,
  data,
  metadata,
  onChange,
  onPublish,
  header,
  fieldsFooter,
  historyContent,
  activeTab,
  setActiveTab,
}: {
  config: Config
  data: Data
  metadata?: Metadata
  onChange: (data: Data) => void
  onPublish: (data: Data) => void | Promise<void>
  header: ReactNode
  fieldsFooter: ReactNode
  historyContent?: ReactNode
  activeTab: SidebarTab
  setActiveTab: (tab: SidebarTab) => void
}) {
  const { currentViewport, setCurrentViewport, previewMode, setPreviewMode, handleAction } =
    useEditorWorkspace(setActiveTab)
  return (
    <PreviewModeContext value={previewMode}>
      <Puck
        config={config}
        data={data}
        metadata={metadata}
        plugins={editorPlugins}
        onChange={onChange}
        onAction={handleAction}
        onPublish={onPublish}
        overrides={editorOverrides}
      >
        <div
          className="
          grid h-dvh grid-cols-[minmax(0,1fr)_auto_300px]
          grid-rows-[auto_auto_1fr] overflow-hidden bg-card
        "
        >
          <div className="col-span-3">{header}</div>
          <PreviewHeading
            className="flex flex-row items-center justify-center gap-6 pt-0.5"
            currentViewport={currentViewport}
            setCurrentViewport={setCurrentViewport}
            previewMode={previewMode}
            setPreviewMode={setPreviewMode}
          />
          <div />
          <SidebarHeading
            className="
            rounded-tl-lg bg-sidebar-primary text-sidebar-primary-foreground
          "
            activeTab={activeTab}
          />

          <Preview className="p-1" currentViewport={currentViewport} />

          <SidebarTabs
            className="
            flex flex-col pt-2
            [&>button]:aria-selected:bg-sidebar-primary
          "
            activeTab={activeTab}
            setActiveTab={setActiveTab}
          />
          <Sidebar
            className="
            border-t-2 border-l-2 border-sidebar-primary bg-sidebar-background
            text-sidebar-foreground
          "
            activeTab={activeTab}
            fieldsFooter={fieldsFooter}
            historyContent={historyContent}
          />
        </div>
      </Puck>
    </PreviewModeContext>
  )
}
