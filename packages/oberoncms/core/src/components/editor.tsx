"use client"

import type { Config, Data } from "@puckeditor/core"
import { useMemo, useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import type { OberonComponentRecord, SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { Header } from "./editor/header"
import { ResolvedPreview } from "./editor/resolved-preview"
import { EditorWorkspace } from "./editor/workspace"
import { withSharedComponents } from "./shared-component-render"
import { SharedExposurePanel } from "./shared-exposure-panel"
import { SharedInstancePanel } from "./shared-instance-panel"

const sharedRootConfig: Config["root"] = {
  label: "Shared Component Settings",
  fields: {
    title: { type: "text", label: "Title" },
  },
}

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
  const baseConfig = useMemo(
    () => (component.type === "shared" ? { ...config, root: sharedRootConfig } : config),
    [component.type, config],
  )
  const [localData, setLocalData] = useLocalData(component.key, baseConfig)
  const [editorData] = useState(() => localData ?? component.data)
  const editorConfig = useMemo(
    () => withSharedComponents(baseConfig, sharedComponents, ResolvedPreview, { data: editorData }),
    [baseConfig, sharedComponents, editorData],
  )

  const onPublish = async (nextData: Data) => {
    await publishComponent({ key: component.key, type: component.type, data: nextData })
    setLocalData(null)
  }

  return (
    <EditorWorkspace
      config={editorConfig}
      data={editorData}
      metadata={withSharedComponentMetadata(undefined, {
        sharedComponents,
        sharedComponentStack: component.type === "shared" ? [component.key] : [],
      })}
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
