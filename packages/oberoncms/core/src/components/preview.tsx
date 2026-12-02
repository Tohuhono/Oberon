import { Render, type Config } from "@puckeditor/core"

import { useLocalData } from "../hooks/use-local-data"
import type { OberonComponentRecord } from "../lib/dtd"

export function Preview({
  component,
  config,
}: {
  component: OberonComponentRecord
  config: Config
}) {
  const [draft] = useLocalData(component.key, config)
  const preview = draft ?? component.data

  return <Render data={preview} config={config} />
}
