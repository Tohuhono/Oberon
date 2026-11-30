"use client"

import type { Config, Data } from "@puckeditor/core"
import { useState } from "react"

import { useBrowserDraftsReady, useLocalData } from "../hooks/use-local-data"
import { useOberonActions } from "../hooks/use-oberon"
import { INITIAL_DATA } from "../lib/dtd"
import { Header } from "./editor/header"
import { EditorWorkspace } from "./editor/workspace"

export function Editor(props: { path: string; data: Data | null; config: Config }) {
  return useBrowserDraftsReady() ? <PageEditor key={props.path} {...props} /> : null
}

function PageEditor({ path, data, config }: Parameters<typeof Editor>[0]) {
  const { publishComponent } = useOberonActions()
  const [localData, setLocalData] = useLocalData(path, config)
  const [editorData] = useState(() => localData ?? data ?? INITIAL_DATA)

  const onPublish = async (pageData: Data) => {
    await publishComponent({ key: path, type: "page", data: pageData })
    setLocalData(null)
  }

  return (
    <EditorWorkspace
      config={config}
      data={editorData}
      onChange={setLocalData}
      onPublish={onPublish}
      header={<Header path={path} onPublish={onPublish} />}
    />
  )
}
