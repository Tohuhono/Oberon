import type { Config, Data } from "@puckeditor/core"
import { useMemo } from "react"

import { useLocalData } from "../hooks/use-local-data"
import type { SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { ResolvedPreview } from "./editor/resolved-preview"
import { withSharedComponents } from "./shared-component-render"

export function Preview({
  path,
  data,
  config,
  sharedComponents,
}: {
  path: string
  config: Config
  data: Data | null
  sharedComponents: SharedComponentLibrary
}) {
  const [draft] = useLocalData(path, config)
  const preview = draft ?? data
  const renderConfig = useMemo(
    () => withSharedComponents(config, sharedComponents, ResolvedPreview, { data: preview }),
    [config, sharedComponents, preview],
  )

  return preview ? (
    <ResolvedPreview
      data={preview}
      config={renderConfig}
      metadata={withSharedComponentMetadata(undefined, { sharedComponents })}
    />
  ) : null
}
