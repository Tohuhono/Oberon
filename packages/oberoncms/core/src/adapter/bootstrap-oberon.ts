import { type OberonConfig } from "../lib/dtd"
import { createTimeOrderedId } from "../lib/utils"
import { getExampleData, getInitialData } from "./get-initial-data"
import { composeAdapter, getComponentTransformVersions } from "./runtime"

export async function bootstrapOberon(config: OberonConfig) {
  console.info("Bootstrap Oberon")

  const { adapter, plugins } = composeAdapter(config, "bootstrap")

  for (const plugin of plugins) {
    await plugin.bootstrap?.()
  }

  const allPages = await adapter.listPages()
  if (!allPages.length) {
    console.log("Initialising welcome page")
    const initial = getInitialData()
    await adapter.createComponent({
      key: initial.key,
      type: initial.type,
      path: initial.path,
      revisionId: createTimeOrderedId(),
      data: initial.data,
      publish: true,
      createdAt: initial.updatedAt,
      createdBy: initial.updatedBy,
    })

    const example = getExampleData()
    await adapter.createComponent({
      key: example.key,
      type: example.type,
      path: example.path,
      revisionId: createTimeOrderedId(),
      data: example.data,
      publish: true,
      createdAt: example.updatedAt,
      createdBy: example.updatedBy,
    })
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
