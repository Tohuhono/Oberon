import { resolveAllData, type Config, type Data, type Metadata } from "@puckeditor/core"
import { Render as PuckRender } from "@puckeditor/core/rsc"

import { withSharedComponent } from "./components/shared-component-render"
import type { OberonClientConfig, PageData, SharedComponentData } from "./lib/dtd"

export async function Render({
  data,
  config,
  sharedComponents = {},
}: {
  data: PageData
  config: OberonClientConfig
  sharedComponents?: Record<string, SharedComponentData>
}) {
  const sharedConfig = withSharedComponent(config, ResolvedPuckTree, sharedComponents)

  return ResolvedPuckTree({
    data,
    config: sharedConfig,
    metadata: { sharedComponents },
  })
}

async function ResolvedPuckTree({
  config,
  data,
  metadata,
}: {
  config: Config
  data: Data
  metadata: Metadata
}) {
  const resolvedData = await resolveAllData(data, config, metadata)
  return <PuckRender data={resolvedData} config={config} metadata={metadata} />
}
