import type { Config, Data } from "@puckeditor/core"
import { useMemo } from "react"

import { useLocalData } from "../hooks/use-local-data"
import type { SharedComponentData } from "../lib/dtd"
import { ResolvedPreview } from "./editor/resolved-preview"
import { withSharedComponent } from "./shared-component-render"

export function Preview({
  path,
  data,
  config,
  sharedComponents,
}: {
  path: string
  config: Config
  data: Data | null
  sharedComponents: Record<string, SharedComponentData>
}) {
  const renderConfig = useMemo(
    () => withSharedComponent(config, ResolvedPreview, sharedComponents),
    [config, sharedComponents],
  )
  const [draft] = useLocalData(path, config)
  const preview = draft ?? data

  return preview ? (
    <ResolvedPreview data={preview} config={renderConfig} metadata={{ sharedComponents }} />
  ) : null
}
