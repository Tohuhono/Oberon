"use client"

import type { Config, Data } from "@puckeditor/core"
import { useMemo, useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import { INITIAL_DATA, type SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { Header } from "./editor/header"
import { ResolvedPreview } from "./editor/resolved-preview"
import { EditorWorkspace } from "./editor/workspace"
import { withSharedComponents } from "./shared-component-render"
import { SharedInstancePanel } from "./shared-instance-panel"

export function Editor(props: {
  path: string
  data: Data | null
  config: Config
  sharedComponents: SharedComponentLibrary
}) {
  return useBrowserDraftsReady() ? <PageEditor key={props.path} {...props} /> : null
}

function PageEditor({ path, data, config, sharedComponents }: Parameters<typeof Editor>[0]) {
  const { publishComponent } = useOberonActions()
  const [localData, setLocalData] = useLocalData(path, config)
  const [editorData] = useState(() => localData ?? data ?? INITIAL_DATA)
  const editorConfig = useMemo(
    () => withSharedComponents(config, sharedComponents, ResolvedPreview, { data: editorData }),
    [config, sharedComponents, editorData],
  )

  const onPublish = async (pageData: Data) => {
    await publishComponent({ key: path, type: "page", data: pageData })
    setLocalData(null)
  }

  return (
    <EditorWorkspace
      config={editorConfig}
      data={editorData}
      metadata={withSharedComponentMetadata(undefined, { sharedComponents })}
      onChange={setLocalData}
      onPublish={onPublish}
      header={<Header path={path} onPublish={onPublish} />}
      fieldsFooter={<SharedInstancePanel path={path} library={sharedComponents} />}
    />
  )
}
