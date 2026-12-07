import { resolveAllData, type Render as PuckClientRender } from "@puckeditor/core"
import { Render as PuckRender } from "@puckeditor/core/rsc"
import type { ComponentProps } from "react"

import { withSharedComponents } from "./components/shared-components/render"
import type { OberonClientConfig, PageData, SharedComponentLibrary } from "./lib/dtd"

export async function Render({
  data,
  config,
  sharedComponents = {},
}: {
  data: PageData
  config: OberonClientConfig
  sharedComponents?: SharedComponentLibrary
}) {
  const sharedConfig = withSharedComponents(config, sharedComponents, ResolvedPuckTree)

  return ResolvedPuckTree({
    data,
    config: sharedConfig,
  })
}

async function ResolvedPuckTree({
  config,
  data,
  metadata,
}: ComponentProps<typeof PuckClientRender>) {
  const resolvedData = await resolveAllData(data, config, metadata)
  return <PuckRender data={resolvedData} config={config} metadata={metadata} />
}
