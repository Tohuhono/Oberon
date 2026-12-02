import { createElement } from "react"

import type { OberonConfig, PageData } from "../lib/dtd"
import { getSharedComponentLibrary } from "../lib/shared-components"
import { Render as BaseRender } from "../render"
import { composeAdapter } from "./compose-adapter"

export function initAdapter(config: OberonConfig) {
  console.info("Initialise Oberon adapter")
  return composeAdapter(config, "runtime").adapter
}

export function initOberon(config: OberonConfig) {
  const adapter = initAdapter(config)

  async function Render({ data }: { data: PageData }) {
    const sharedComponents = await getSharedComponentLibrary(adapter)
    return createElement(BaseRender, { data, config: config.client, sharedComponents })
  }

  return { adapter, Render }
}
