import type { Config } from "@puckeditor/core"
import { useMemo } from "react"

import { useLocalData } from "../hooks/use-local-data"
import type { OberonComponentRecord, SharedComponentLibrary } from "../lib/dtd"
import { withSharedComponentMetadata } from "../lib/shared-components"
import { ResolvedPreview } from "./editor/resolved-preview"
import { withSharedComponents } from "./shared-component-render"

export function Preview({
  component,
  config,
  sharedComponents,
}: {
  component: OberonComponentRecord
  config: Config
  sharedComponents: SharedComponentLibrary
}) {
  const [draft] = useLocalData(component.key, config)
  const preview = draft ?? component.data
  const renderConfig = useMemo(
    () => withSharedComponents(config, sharedComponents, ResolvedPreview, { data: preview }),
    [config, sharedComponents, preview],
  )

  return (
    <ResolvedPreview
      data={preview}
      config={renderConfig}
      metadata={withSharedComponentMetadata(undefined, {
        sharedComponents,
        sharedComponentStack: component.type === "shared" ? [component.key] : [],
        showUnavailableSharedContent: component.type === "shared",
      })}
    />
  )
}
