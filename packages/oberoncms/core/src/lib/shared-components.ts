import {
  migrate,
  walkTree,
  type ComponentData,
  type Config,
  type Data,
  type Metadata,
} from "@puckeditor/core"
import { createElement, Fragment } from "react"
import { z } from "zod"

import {
  SharedExposureSchema,
  type OberonAdapter,
  type OberonSharedComponentRecord,
  type PageData,
  type SharedComponentLibrary,
  type SharedExposure,
} from "./dtd"

const SharedExposuresSchema = z.array(SharedExposureSchema.extend({ label: z.string() }))

export function getSharedComponentTitle(data: PageData, fallback: string) {
  const title: unknown = data.root.props?.title
  return typeof title === "string" && title.trim() ? title : fallback
}

export function getSharedComponentExposures(data: PageData): SharedExposure[] {
  const parsed = SharedExposuresSchema.safeParse(data.root.props?.exposures)
  return parsed.success ? parsed.data : []
}

export function isSharedComponentKey(type: string) {
  return type.startsWith("/_shared/")
}

export function createSharedExposureKey(prop: string) {
  return `${prop}__${crypto.randomUUID().replaceAll("-", "_")}`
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
): Promise<SharedComponentLibrary> {
  const components = await getSharedComponentRecords(adapter)
  return Object.fromEntries(components.map(({ key, data }) => [key, data]))
}

export function withSharedComponentMetadata(
  metadata: Metadata | undefined,
  updates: {
    sharedComponents?: SharedComponentLibrary
    sharedComponentStack?: readonly string[]
    showUnavailableSharedContent?: boolean
  },
): Metadata {
  return { ...metadata, ...updates }
}

export function readSharedComponentMetadata(
  metadata: Metadata | undefined,
  fallbackLibrary: SharedComponentLibrary,
) {
  const sharedComponents: SharedComponentLibrary = metadata?.sharedComponents ?? fallbackLibrary
  const sharedComponentStack: readonly string[] = Array.isArray(metadata?.sharedComponentStack)
    ? metadata.sharedComponentStack.filter((item): item is string => typeof item === "string")
    : []
  const showUnavailableSharedContent = metadata?.showUnavailableSharedContent === true

  return {
    sharedComponents,
    sharedComponentStack,
    showUnavailableSharedContent,
  }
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

export function findSharedReferences(
  data: Data,
  config: Config,
  library: SharedComponentLibrary = {},
) {
  const components: Config["components"] = { ...config.components }
  const walkConfig: Config = { ...config, components }
  for (const [key, sharedComponent] of Object.entries(library)) {
    const { fields } = getSharedInstanceProps(sharedComponent, walkConfig)
    const slotFields = Object.fromEntries(
      Object.entries(fields).filter(([, field]) => field.type === "slot"),
    )
    components[key] = { fields: slotFields, render: () => createElement(Fragment) }
  }

  const references = new Set<string>()
  walkTree(migrate(data, walkConfig), walkConfig, (content) => {
    for (const node of content) {
      if (isSharedComponentKey(node.type)) {
        references.add(node.type)
      }
    }
  })

  return [...references]
}

export function sharedComponentEditorUrl(key: string, returnTo: string | null) {
  const search = new URLSearchParams({ source: key })
  if (returnTo) search.set("returnTo", returnTo)
  return `/cms/library?${search}`
}
