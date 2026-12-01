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

export const SHARED_COMPONENT_TYPE = "SharedComponent"
const sharedPalettePrefix = "SharedPalette_"

export function sharedEditorType(key: string) {
  return `${sharedPalettePrefix}${encodeURIComponent(key)}`
}

export function isSharedEditorComponent(type: string) {
  return type === SHARED_COMPONENT_TYPE || type.startsWith(sharedPalettePrefix)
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
  if (prop === "id" || prop === "puck" || isSharedEditorComponent(node.type)) return
  const fields = config.components[node.type]?.fields
  return fields && Object.hasOwn(fields, prop) ? fields[prop] : undefined
}

export function indexSharedTree(tree: Data, exposures: SharedExposure[], config: Config) {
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

export function getSharedInstanceProps(sharedComponent: Data, config: Config) {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const defaultProps: Record<string, unknown> = {}
  const exposures = getSharedComponentExposures(sharedComponent)
  const { nodes, owned } = indexSharedTree(migrate(sharedComponent, config), exposures, config)

  for (const exposure of exposures) {
    if (owned.has(exposure.nodeId)) continue
    const node = nodes.get(exposure.nodeId)
    const field = node && getExposureField(node, exposure.prop, config)
    if (!node || !field) continue
    const value = Object.hasOwn(node.props, exposure.prop)
      ? node.props[exposure.prop]
      : config.components[node.type]?.defaultProps?.[exposure.prop]

    fields[exposure.key] = { ...field, label: exposure.label || exposure.prop }
    defaultProps[exposure.key] =
      field.type === "slot" ? (isSlotContent(value) ? value : []) : value === undefined ? "" : value
  }

  return { fields, defaultProps }
}

function withSharedSlotFields(config: Config, library: SharedComponentLibrary): Config {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const sharedConfig: Config = {
    ...config,
    components: {
      ...config.components,
      [SHARED_COMPONENT_TYPE]: { fields, render: () => createElement(Fragment) },
    },
  }
  for (const sharedComponent of Object.values(library)) {
    const instance = getSharedInstanceProps(sharedComponent, sharedConfig)
    for (const [prop, field] of Object.entries(instance.fields)) {
      if (field.type === "slot") fields[prop] = field
    }
  }
  return sharedConfig
}

export function findSharedReferences(
  data: Data,
  config: Config,
  library: SharedComponentLibrary = {},
) {
  const walkConfig = withSharedSlotFields(config, library)
  const references = new Set<string>()
  const migratedData = migrate(data, walkConfig)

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
  walkTree(migratedData, walkConfig, collect)

  return [...references]
}

export function sharedComponentEditorUrl(key: string, returnTo: string | null) {
  const search = new URLSearchParams({ source: key })
  if (returnTo) search.set("returnTo", returnTo)
  return `/cms/library?${search}`
}
