import { walkTree, type ComponentData, type Config, type Data } from "@puckeditor/core"

import type { OberonAdapter, PageData, SharedComponentLibrary, SharedExposure } from "./dtd"

export function getSharedComponentTitle(data: PageData, fallback: string) {
  const title: unknown = data.root.props?.title
  return typeof title === "string" && title.trim() ? title : fallback
}

export function getSharedComponentExposures(data: PageData): SharedExposure[] {
  return Array.isArray(data.root.props?.exposures) ? data.root.props.exposures : []
}

export function isSharedComponentKey(type: string) {
  return type.startsWith("/_shared/")
}

export async function getSharedComponentLibrary(
  adapter: Pick<OberonAdapter, "listComponents" | "getComponent">,
): Promise<SharedComponentLibrary> {
  const components = await adapter.listComponents("shared")
  const records = await Promise.all(components.map(({ key }) => adapter.getComponent({ key })))
  return Object.fromEntries(
    records.filter((component) => component?.type === "shared").map(({ key, data }) => [key, data]),
  )
}

export function getExposureField(node: ComponentData, prop: string, config: Config) {
  if (prop === "id" || prop === "puck" || isSharedComponentKey(node.type)) return
  const fields = config.components[node.type]?.fields
  return fields && Object.hasOwn(fields, prop) ? fields[prop] : undefined
}

export function indexSharedTree(tree: Data, config: Config) {
  const nodes = new Map<string, ComponentData>()
  walkTree(tree, config, (content) => {
    for (const node of content) nodes.set(node.props.id, node)
  })
  return nodes
}

export function sharedComponentEditorUrl(key: string, returnTo?: string | null) {
  if (!returnTo) return `/cms/edit${key}`
  const search = new URLSearchParams({ returnTo })
  return `/cms/edit${key}?${search}`
}
