import { type OberonConfig } from "../lib/dtd"
import { getExampleData, getInitialData } from "./get-initial-data"
import { composeAdapter, getComponentTransformVersions } from "./runtime"

export async function bootstrapOberon(config: OberonConfig) {
  console.info("Bootstrap Oberon")

  const { adapter, plugins } = composeAdapter(config, "bootstrap")

  for (const plugin of plugins) {
    await plugin.bootstrap?.()
  }

  const allPages = await adapter.listComponents("page")
  if (!allPages.length) {
    console.log("Initialising welcome page")
    await adapter.updateComponent(getInitialData())
    await adapter.updateComponent(getExampleData())
  }

  const site = await adapter.getSite()
  if (!site) {
    await adapter.updateSite({
      version: config.client.version,
      components: getComponentTransformVersions(config.client),
      updatedAt: new Date(),
      updatedBy: "system",
    })
  }
}
