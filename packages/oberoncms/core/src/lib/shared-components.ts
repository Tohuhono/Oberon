import { migrate, walkTree, type ComponentData, type Config, type Data } from "@puckeditor/core"

import type { OberonAdapter, OberonSharedComponentRecord, SharedComponentData } from "./dtd"

export const SHARED_COMPONENT_TYPE = "SharedComponent"
const sharedPalettePrefix = "SharedPalette_"

export function sharedEditorType(key: string) {
  return `${sharedPalettePrefix}${encodeURIComponent(key)}`
}

export function isSharedEditorComponent(type: string) {
  return type === SHARED_COMPONENT_TYPE || type.startsWith(sharedPalettePrefix)
}

export function createSharedExposureKey() {
  return `instance_${crypto.randomUUID().replaceAll("-", "_")}`
}

export async function getSharedComponentRecords(
  adapter: Pick<OberonAdapter, "listComponents" | "getComponent">,
): Promise<OberonSharedComponentRecord[]> {
  const components = await adapter.listComponents("shared")
  const records = await Promise.all(components.map(({ key }) => adapter.getComponent({ key })))
  return records.filter((component) => component?.type === "shared")
}

export async function getSharedComponentLibrary(
  adapter: Pick<OberonAdapter, "listComponents" | "getComponent">,
) {
  const components = await getSharedComponentRecords(adapter)
  return Object.fromEntries(components.map(({ key, data }) => [key, data]))
}

export function getExposureField(node: ComponentData, prop: string, config: Config) {
  if (prop === "id" || prop === "puck" || isSharedEditorComponent(node.type)) return
  const fields = config.components[node.type]?.fields
  return fields && Object.hasOwn(fields, prop) ? fields[prop] : undefined
}

export function indexSharedTree(
  tree: Data,
  exposures: SharedComponentData["exposures"],
  config: Config,
) {
  const nodes = new Map<string, ComponentData>()
  walkTree(tree, config, (content) => {
    for (const node of content) nodes.set(node.props.id, node)
  })
  const owned = new Set<string>()
  for (const { nodeId, prop } of exposures) {
    const node = nodes.get(nodeId)
    if (!node || getExposureField(node, prop, config)?.type !== "slot") continue
    const children: unknown = node.props[prop]
    if (isSlotContent(children)) {
      walkTree({ root: {}, content: children }, config, (content) => {
        for (const child of content) owned.add(child.props.id)
      })
    }
  }
  return { nodes, owned }
}

function isComponentData(value: unknown): value is Data["content"][number] {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string" &&
    "props" in value &&
    typeof value.props === "object" &&
    value.props !== null
  )
}

export function isSlotContent(value: unknown): value is Data["content"] {
  return Array.isArray(value) && value.every((item) => isComponentData(item))
}

export function getSharedInstanceProps(source: SharedComponentData, config: Config) {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const defaultProps: Record<string, unknown> = {}
  const { nodes, owned } = indexSharedTree(migrate(source.tree, config), source.exposures, config)

  for (const exposure of source.exposures) {
    if (owned.has(exposure.nodeId)) continue
    const node = nodes.get(exposure.nodeId)
    const field = node && getExposureField(node, exposure.prop, config)
    if (!node || !field) continue
    const value = Object.hasOwn(source.defaults, exposure.key)
      ? source.defaults[exposure.key]
      : Object.hasOwn(node.props, exposure.prop)
        ? node.props[exposure.prop]
        : config.components[node.type]?.defaultProps?.[exposure.prop]

    fields[exposure.key] = { ...field, label: exposure.label }
    defaultProps[exposure.key] =
      field.type === "slot" ? (isSlotContent(value) ? value : []) : value === undefined ? "" : value
  }

  return { fields, defaultProps }
}

export function findSharedReferences(
  data: Data,
  config: Config,
  defaults: SharedComponentData["defaults"] = {},
) {
  const references = new Set<string>()
  const migratedData = migrate(data, config)

  const collect = (content: Data["content"]) => {
    for (const node of content) {
      if (node.type !== SHARED_COMPONENT_TYPE) {
        continue
      }

      const sharedComponentKey = node.props.sharedComponentKey
      if (typeof sharedComponentKey === "string" && sharedComponentKey) {
        references.add(sharedComponentKey)
      }
    }
  }
  walkTree(migratedData, config, collect)
  for (const value of Object.values(defaults)) {
    if (isSlotContent(value)) {
      walkTree({ root: {}, content: value }, config, collect)
    }
  }

  return [...references]
}

export function sourceEditorUrl(key: string, returnTo: string | null) {
  const search = new URLSearchParams({ source: key })
  if (returnTo) search.set("returnTo", returnTo)
  return `/cms/library?${search}`
}
