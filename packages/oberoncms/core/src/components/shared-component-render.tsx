import {
  migrate,
  walkTree,
  type Config,
  type Data,
  type Metadata,
  type SlotComponent,
} from "@puckeditor/core"
import { createElement, Fragment, type ComponentType, type ReactElement } from "react"

import type { SharedComponentData } from "../lib/dtd"
import {
  getExposureField,
  getSharedInstanceProps,
  isSlotContent,
  SHARED_COMPONENT_TYPE,
  sharedEditorType,
} from "../lib/shared-components"
import { SharedSlot, SharedSlotOwner } from "./editor/shared-slot"

type SharedComponentLibrary = Record<string, SharedComponentData>
type SharedTreeRenderer = ComponentType<{
  config: Config
  data: Data
  metadata: Metadata
}>

function isRenderedSlot(value: unknown): value is SlotComponent {
  return typeof value === "function"
}

function renderSharedSource(
  {
    id,
    puck: { metadata, isEditing },
    sharedComponentKey,
    ...values
  }: Parameters<Config["components"][string]["render"]>[0],
  config: Config,
  fallbackLibrary: SharedComponentLibrary,
  RenderTree: SharedTreeRenderer,
) {
  const key: unknown = sharedComponentKey
  const library: SharedComponentLibrary = metadata.sharedComponents ?? fallbackLibrary
  const stack: readonly string[] = Array.isArray(metadata.sharedComponentStack)
    ? metadata.sharedComponentStack
    : []
  const showUnavailable = isEditing || metadata.showUnavailableSharedContent === true
  const source = typeof key === "string" && Object.hasOwn(library, key) ? library[key] : undefined
  if (typeof key !== "string" || !source || stack.includes(key)) {
    if (!showUnavailable) return createElement(Fragment)
    return (
      <p className="rounded border border-dashed p-2 text-sm">
        {source
          ? `Circular Shared component reference: ${source.name}`
          : "Shared component unavailable"}
      </p>
    )
  }

  const slots = new Map<string, Record<string, SlotComponent>>()
  const slotOwners = new Set<string>()
  const exposuresByNode = Map.groupBy(source.exposures, ({ nodeId }) => nodeId)
  const tree = migrate(source.tree, config)
  const data = walkTree(tree, config, (content) =>
    content.map((node) => {
      const props: typeof node.props = { ...node.props, id: `${id}__${node.props.id}` }
      for (const exposure of exposuresByNode.get(node.props.id) ?? []) {
        if (!Object.hasOwn(values, exposure.key)) continue
        const value = values[exposure.key]
        const field = getExposureField(node, exposure.prop, config)
        if (!field) continue
        if (field.type !== "slot" || !isRenderedSlot(value)) {
          props[exposure.prop] = value
          continue
        }
        const slot: SlotComponent = isEditing
          ? (slotProps) => <SharedSlot slotKey={exposure.key} slot={value} props={slotProps} />
          : value
        slots.set(props.id, { ...slots.get(props.id), [exposure.prop]: slot })
        slotOwners.add(node.type)
        props[exposure.prop] = []
      }
      return { ...node, props }
    }),
  )

  const components = { ...config.components }
  for (const type of slotOwners) {
    const component = config.components[type]
    if (!component) continue
    components[type] = {
      ...component,
      render: (props) => createElement(component.render, { ...props, ...slots.get(props.id) }),
    }
  }

  const rendered = (
    <RenderTree
      config={{ ...config, components, root: config.root && { ...config.root, render: undefined } }}
      data={data}
      metadata={{
        ...metadata,
        showUnavailableSharedContent: showUnavailable,
        sharedComponentStack: [...stack, key],
      }}
    />
  )
  return isEditing && slots.size > 0 ? <SharedSlotOwner>{rendered}</SharedSlotOwner> : rendered
}

export function withSharedComponent(
  config: Config,
  renderTree: SharedTreeRenderer,
  library: SharedComponentLibrary,
) {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const component: Config["components"][string] = {
    label: "Shared component",
    fields,
    resolveData: (data) => {
      const key: unknown = data.props.sharedComponentKey
      if (typeof key !== "string" || !Object.hasOwn(library, key)) return data
      const source = library[key]
      if (!source) return data
      const { defaultProps } = getSharedInstanceProps(source, sharedConfig)
      // Puck fills declared slots before resolveData. Only supply scalar defaults here.
      const defaults = Object.fromEntries(
        Object.entries(defaultProps).filter(([prop]) => !Object.hasOwn(fields, prop)),
      )
      return { props: { ...defaults, ...data.props } }
    },
    render: (props): ReactElement => renderSharedSource(props, sharedConfig, library, renderTree),
  }
  const sharedConfig = {
    ...config,
    components: { ...config.components, [SHARED_COMPONENT_TYPE]: component },
  }
  for (const source of Object.values(library)) {
    const instance = getSharedInstanceProps(source, sharedConfig)
    for (const [prop, field] of Object.entries(instance.fields)) {
      if (field.type === "slot") fields[prop] = field
    }
  }

  return sharedConfig
}

export function withSharedEditorComponents(
  config: Config,
  library: SharedComponentLibrary,
  renderTree: SharedTreeRenderer,
) {
  const sharedConfig = withSharedComponent(config, renderTree, library)
  const component = sharedConfig.components[SHARED_COMPONENT_TYPE]
  const instances = new Map(
    Object.entries(library).map(([key, source]) => {
      const type = sharedEditorType(key)
      const { fields, defaultProps } = getSharedInstanceProps(source, sharedConfig)
      const slotProps = Object.keys(fields).filter((prop) => fields[prop]?.type === "slot")
      return [type, { key, type, name: source.name, fields, defaultProps, slotProps }]
    }),
  )

  const getEditorInstance = (node: Data["content"][number]) => {
    const key: unknown = node.props.sharedComponentKey
    if (node.type === SHARED_COMPONENT_TYPE && typeof key === "string") {
      return instances.get(sharedEditorType(key))
    }
  }

  const copySlot = (content: Data["content"], ids: "assign" | "omit") =>
    walkTree<Data>({ root: {}, content }, sharedConfig, (children) =>
      children.map((node) => {
        const props = { ...node.props }
        // Puck assigns IDs to slot templates only when they have no ID.
        if (ids === "omit") Reflect.deleteProperty(props, "id")
        else props.id = crypto.randomUUID()
        const instance = getEditorInstance(node)
        return { ...node, type: instance?.type ?? node.type, props }
      }),
    ).content

  // Puck defaults missing slots to empty arrays. Apply the source defaults before using alias fields.
  const components: Config["components"] = {
    ...sharedConfig.components,
    [SHARED_COMPONENT_TYPE]: { ...component, fields: {} },
  }
  for (const { key, type, name, fields, defaultProps, slotProps } of instances.values()) {
    const templateProps: Record<string, unknown> = { ...defaultProps, sharedComponentKey: key }
    for (const prop of slotProps) {
      const value = defaultProps[prop]
      if (isSlotContent(value)) templateProps[prop] = copySlot(value, "omit")
    }
    components[type] = {
      label: name,
      fields,
      defaultProps: templateProps,
      render: (props) => component.render({ ...props, sharedComponentKey: key }),
    }
  }

  const sessionConfig: Config = {
    ...sharedConfig,
    components,
    categories: {
      ...sharedConfig.categories,
      "Shared components": { title: "Shared components", components: [...instances.keys()] },
    },
  }
  const toEditorData = (data: Data): Data =>
    walkTree(migrate(data, sessionConfig), sessionConfig, (content) =>
      content.map((node) => {
        const instance = getEditorInstance(node)
        if (!instance) return node

        const props = { ...instance.defaultProps, ...node.props }
        for (const prop of instance.slotProps) {
          const existing = node.props[prop]
          const fallback = instance.defaultProps[prop]
          if (isSlotContent(existing)) {
            props[prop] = toEditorData({ root: {}, content: existing }).content
          } else if (isSlotContent(fallback)) {
            props[prop] = copySlot(fallback, "assign")
          }
        }
        return { ...node, type: instance.type, props }
      }),
    )

  return {
    config: sessionConfig,
    toEditorData,
    toStoredData: (data: Data) =>
      walkTree(data, sessionConfig, (content) =>
        content.map((node) => {
          const instance = instances.get(node.type)
          return instance
            ? {
                ...node,
                type: SHARED_COMPONENT_TYPE,
                props: { ...node.props, sharedComponentKey: instance.key },
              }
            : node
        }),
      ),
  }
}
