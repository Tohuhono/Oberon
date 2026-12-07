"use client"

import type { Config, Data } from "@puckeditor/core"
import { useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import type { OberonComponentRecord, SharedComponentLibrary } from "../lib/dtd"
import { Header } from "./editor/header"
import { SharedExposurePanel } from "./editor/shared-exposure-panel"
import { SharedInstancePanel } from "./editor/shared-instance-panel"
import { EditorWorkspace } from "./editor/workspace"

export function Editor(props: {
  component: OberonComponentRecord
  config: Config
  sharedComponents: SharedComponentLibrary
  returnTo: string | null
}) {
  return useBrowserDraftsReady() ? <ComponentEditor key={props.component.key} {...props} /> : null
}

function ComponentEditor({
  component,
  config,
  sharedComponents,
  returnTo,
}: Parameters<typeof Editor>[0]) {
  const { publishComponent } = useOberonActions()
  const [localData, setLocalData] = useLocalData(component.key, config)
  const [editorData] = useState(() => localData ?? component.data)

  const onPublish = async (nextData: Data) => {
    await publishComponent({ key: component.key, type: component.type, data: nextData })
    setLocalData(null)
  }

  return (
    <EditorWorkspace
      config={config}
      data={editorData}
      metadata={component.type === "shared" ? { sharedComponentStack: [component.key] } : undefined}
      onChange={setLocalData}
      onPublish={onPublish}
      header={
        <Header
          componentKey={component.key}
          type={component.type}
          returnTo={returnTo}
          onPublish={onPublish}
        />
      }
      fieldsFooter={
        component.type === "shared" ? (
          <SharedExposurePanel />
        ) : (
          <SharedInstancePanel path={component.key} library={sharedComponents} />
        )
      }
    />
  )
}
