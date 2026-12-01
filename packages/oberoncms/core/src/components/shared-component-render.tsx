import {
  migrate,
  walkTree,
  type Config,
  type Data,
  type Render,
  type SlotComponent,
} from "@puckeditor/core"
import {
  createElement,
  Fragment,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
} from "react"

import type { SharedComponentLibrary } from "../lib/dtd"
import {
  getExposureField,
  getSharedComponentExposures,
  getSharedComponentTitle,
  getSharedInstanceProps,
  isSlotContent,
  readSharedComponentMetadata,
  SHARED_COMPONENT_TYPE,
  sharedEditorType,
  withSharedComponentMetadata,
} from "../lib/shared-components"
import { SharedSlot, SharedSlotOwner } from "./editor/shared-slot"

function isRenderedSlot(value: unknown): value is SlotComponent {
  return typeof value === "function"
}

function renderSharedComponent(
  {
    id,
    puck: { metadata, isEditing },
    sharedComponentKey,
    ...values
  }: Parameters<Config["components"][string]["render"]>[0],
  config: Config,
  fallbackLibrary: SharedComponentLibrary,
  RenderTree: ComponentType<ComponentProps<typeof Render>>,
) {
  const key: unknown = sharedComponentKey
  const {
    sharedComponents: library,
    sharedComponentStack: stack,
    showUnavailableSharedContent,
  } = readSharedComponentMetadata(metadata, fallbackLibrary)
  const showUnavailable = isEditing || showUnavailableSharedContent
  const sharedComponent =
    typeof key === "string" && Object.hasOwn(library, key) ? library[key] : undefined
  if (typeof key !== "string" || !sharedComponent || stack.includes(key)) {
    if (!showUnavailable) return createElement(Fragment)
    return (
      <p className="rounded border border-dashed p-2 text-sm">
        {sharedComponent && typeof key === "string"
          ? `Circular Shared component reference: ${getSharedComponentTitle(sharedComponent, key)}`
          : "Shared component unavailable"}
      </p>
    )
  }

  const slots = new Map<string, Record<string, SlotComponent>>()
  const slotOwners = new Set<string>()
  const exposuresByNode = Map.groupBy(
    getSharedComponentExposures(sharedComponent),
    ({ nodeId }) => nodeId,
  )
  const tree = migrate(sharedComponent, config)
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
      metadata={withSharedComponentMetadata(metadata, {
        showUnavailableSharedContent: showUnavailable,
        sharedComponentStack: [...stack, key],
      })}
    />
  )
  return isEditing && slots.size > 0 ? <SharedSlotOwner>{rendered}</SharedSlotOwner> : rendered
}

export function withSharedComponent(
  config: Config,
  renderTree: ComponentType<ComponentProps<typeof Render>>,
  library: SharedComponentLibrary,
) {
  const fields: NonNullable<Config["components"][string]["fields"]> = {}
  const component: Config["components"][string] = {
    label: "Shared component",
    fields,
    resolveData: (data) => {
      const key: unknown = data.props.sharedComponentKey
      if (typeof key !== "string" || !Object.hasOwn(library, key)) return data
      const sharedComponent = library[key]
      if (!sharedComponent) return data
      const { defaultProps } = getSharedInstanceProps(sharedComponent, sharedConfig)
      // In Puck 0.24, Puck fills declared slot fields before resolveData runs, so slot defaults
      // cannot be applied here without overwriting instance slots; supply only scalar defaults.
      // https://puckeditor.com/docs/api-reference/configuration/component-config#resolvedata
      const defaults = Object.fromEntries(
        Object.entries(defaultProps).filter(([prop]) => !Object.hasOwn(fields, prop)),
      )
      return { props: { ...defaults, ...data.props } }
    },
    render: (props): ReactElement =>
      renderSharedComponent(props, sharedConfig, library, renderTree),
  }
  const sharedConfig = {
    ...config,
    components: { ...config.components, [SHARED_COMPONENT_TYPE]: component },
  }
  for (const sharedComponent of Object.values(library)) {
    const instance = getSharedInstanceProps(sharedComponent, sharedConfig)
    for (const [prop, field] of Object.entries(instance.fields)) {
      if (field.type === "slot") fields[prop] = field
    }
  }

  return sharedConfig
}

export function withSharedEditorComponents(
  config: Config,
  library: SharedComponentLibrary,
  renderTree: ComponentType<ComponentProps<typeof Render>>,
) {
  const sharedConfig = withSharedComponent(config, renderTree, library)
  const component = sharedConfig.components[SHARED_COMPONENT_TYPE]
  const instances = new Map(
    Object.entries(library).map(([key, sharedComponent]) => {
      const type = sharedEditorType(key)
      const { fields, defaultProps } = getSharedInstanceProps(sharedComponent, sharedConfig)
      const slotProps = Object.keys(fields).filter((prop) => fields[prop]?.type === "slot")
      return [
        type,
        {
          key,
          type,
          name: getSharedComponentTitle(sharedComponent, key),
          fields,
          defaultProps,
          slotProps,
        },
      ]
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
        // In Puck 0.24, defaultProps slot templates only receive fresh generated IDs on insert
        // when the template items omit `id`.
        // https://puckeditor.com/docs/api-reference/fields/slot
        if (ids === "omit") Reflect.deleteProperty(props, "id")
        else props.id = crypto.randomUUID()
        const instance = getEditorInstance(node)
        return { ...node, type: instance?.type ?? node.type, props }
      }),
    ).content

  // In Puck 0.24, migrate() initializes declared missing slot fields to empty arrays.
  // Clear fields on SharedComponent so toEditorData can apply Shared component slot defaults
  // before mapping to per-component alias types.
  // https://puckeditor.com/docs/api-reference/fields/slot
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
