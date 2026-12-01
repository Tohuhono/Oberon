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
import { withSharedEditorComponents } from "./shared-component-render"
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
  const editorSession = useMemo(
    () => withSharedEditorComponents(config, sharedComponents, ResolvedPreview),
    [config, sharedComponents],
  )
  const [localData, setLocalData] = useLocalData(path, config)
  const [editorData] = useState(() => editorSession.toEditorData(localData ?? data ?? INITIAL_DATA))

  const onPublish = async (pageData: Data) => {
    const storedData = editorSession.toStoredData(pageData)
    await publishComponent({ key: path, type: "page", data: storedData })
    setLocalData(null)
  }

  return (
    <EditorWorkspace
      config={editorSession.config}
      data={editorData}
      metadata={withSharedComponentMetadata(undefined, { sharedComponents })}
      onChange={(nextData) => setLocalData(editorSession.toStoredData(nextData))}
      onPublish={onPublish}
      header={<Header path={path} onPublish={onPublish} />}
      fieldsFooter={<SharedInstancePanel path={path} library={sharedComponents} />}
    />
  )
}
