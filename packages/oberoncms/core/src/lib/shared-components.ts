import { migrate, walkTree, type ComponentData, type Config, type Data } from "@puckeditor/core"
import { createElement, Fragment } from "react"

import type {
  OberonAdapter,
  OberonSharedComponentRecord,
  PageData,
  SharedComponentLibrary,
  SharedExposure,
} from "./dtd"

const RESERVED_EXPOSURE_PROPS = new Set(["id", "puck"])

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

export function createSharedComponent(title: string) {
  return {
    key: `/_shared/${crypto.randomUUID()}`,
    type: "shared" as const,
    data: {
      content: [],
      root: { props: { title: title.trim(), exposures: [] } },
    } satisfies PageData,
  }
}

export function createExposedPropKey(prop: string) {
  return `${prop}__${crypto.randomUUID().replaceAll("-", "_")}`
}

export function isExposedPropKey(key: unknown, prop: string) {
  return typeof key === "string" && key.length > prop.length + 2 && key.startsWith(`${prop}__`)
}

export async function listSharedComponents(
  adapter: Pick<OberonAdapter, "listComponents" | "getComponent" | "getRevision">,
): Promise<OberonSharedComponentRecord[]> {
  const components = await adapter.listComponents("shared")
  const records = await Promise.all(
    components.map(async ({ key }) => {
      const component = await adapter.getComponent({ key })
      if (component?.type !== "shared") return null
      const data =
        component.publishedRevisionId === component.latestRevisionId && component.publishedData
          ? component.publishedData
          : (
              await adapter.getRevision({
                componentKey: component.key,
                revisionId: component.latestRevisionId,
              })
            )?.data
      if (!data) return null
      return { ...component, type: "shared" as const, data }
    }),
  )
  return records.filter((component): component is OberonSharedComponentRecord => component !== null)
}

export async function getSharedComponentLibrary(
  adapter: Pick<OberonAdapter, "listComponents" | "getPublishedComponent">,
): Promise<SharedComponentLibrary> {
  const components = await adapter.listComponents("shared")
  const published = await Promise.all(
    components
      .filter(({ publishedRevisionId }) => publishedRevisionId !== null)
      .map(({ key }) => adapter.getPublishedComponent({ key })),
  )
  return Object.fromEntries(
    published
      .filter((component) => component !== null)
      .map(({ key, publishedData }) => [key, publishedData]),
  )
}

export function getExposureField(node: ComponentData, prop: string, config: Config) {
  if (RESERVED_EXPOSURE_PROPS.has(prop) || isSharedComponentKey(node.type)) return
  const fields = config.components[node.type]?.fields
  return fields && Object.hasOwn(fields, prop) ? fields[prop] : undefined
}

export function getExposableFields(node: ComponentData, config: Config) {
  if (isSharedComponentKey(node.type)) return []
  const fields = config.components[node.type]?.fields
  if (!fields) return []
  return Object.entries(fields).filter(([prop]) => !RESERVED_EXPOSURE_PROPS.has(prop))
}

export function toggleSharedExposure(
  exposures: SharedExposure[],
  target: { nodeId: string; prop: string; label?: string },
  exposed: boolean,
): SharedExposure[] {
  const existing = exposures.find(
    (item) => item.nodeId === target.nodeId && item.prop === target.prop,
  )
  if (exposed) {
    if (existing) return exposures
    return [
      ...exposures,
      {
        key: createExposedPropKey(target.prop),
        nodeId: target.nodeId,
        prop: target.prop,
        label: target.label || target.prop,
      },
    ]
  }
  return existing
    ? exposures.filter((item) => item.nodeId !== target.nodeId || item.prop !== target.prop)
    : exposures
}

export function renameSharedExposure(
  exposures: SharedExposure[],
  key: string,
  label: string,
): SharedExposure[] {
  return exposures.map((item) => (item.key === key ? { ...item, label } : item))
}

export function removeSharedExposure(exposures: SharedExposure[], key: string): SharedExposure[] {
  return exposures.filter((item) => item.key !== key)
}

export function indexSharedTree(tree: Data, config: Config) {
  const nodes = new Map<string, ComponentData>()
  walkTree(tree, config, (content) => {
    for (const node of content) nodes.set(node.props.id, node)
  })
  return nodes
}

export function getSharedInstanceProps(sharedComponent: Data, config: Config) {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const defaultProps: Record<string, unknown> = {}
  const exposures = getSharedComponentExposures(sharedComponent)
  const nodes = indexSharedTree(migrate(sharedComponent, config), config)

  for (const exposure of exposures) {
    const node = nodes.get(exposure.nodeId)
    const field = node && getExposureField(node, exposure.prop, config)
    if (!node || !field) continue
    const value = Object.hasOwn(node.props, exposure.prop)
      ? node.props[exposure.prop]
      : config.components[node.type]?.defaultProps?.[exposure.prop]

    fields[exposure.key] = { ...field, label: exposure.label || exposure.prop }
    defaultProps[exposure.key] = field.type === "slot" ? [] : value === undefined ? "" : value
  }

  return { fields, defaultProps }
}

export function countSharedComponentReferences(
  consumers: ReadonlyArray<{ key: string; data: PageData }>,
  config: Config,
) {
  const walkConfig: Config = { ...config, components: { ...config.components } }
  for (const consumer of consumers) {
    if (!isSharedComponentKey(consumer.key) || walkConfig.components[consumer.key]) continue
    const { fields } = getSharedInstanceProps(consumer.data, walkConfig)
    walkConfig.components[consumer.key] = { fields, render: () => createElement(Fragment) }
  }

  const counts = new Map<string, number>()
  for (const consumer of consumers) {
    const references = new Set<string>()
    walkTree(migrate(consumer.data, walkConfig), walkConfig, (content) => {
      for (const node of content) {
        if (isSharedComponentKey(node.type) && node.type !== consumer.key) {
          references.add(node.type)
        }
      }
    })
    for (const referencedKey of references) {
      counts.set(referencedKey, (counts.get(referencedKey) ?? 0) + 1)
    }
  }
  return counts
}

export function sharedComponentEditorUrl(key: string, returnTo?: string | null) {
  if (!returnTo) return `/cms/edit${key}`
  const search = new URLSearchParams({ returnTo })
  return `/cms/edit${key}?${search}`
}
