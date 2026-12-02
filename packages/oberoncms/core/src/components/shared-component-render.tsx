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
  indexSharedTree,
} from "../lib/shared-components"
import { SharedSlot, SharedSlotOwner } from "./editor/shared-slot"

function isRenderedSlot(value: unknown): value is SlotComponent {
  return typeof value === "function"
}

function getSharedInstanceProps(sharedComponent: Data, config: Config) {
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

function renderSharedComponent(
  key: string,
  {
    id,
    puck: { metadata, isEditing },
    ...values
  }: Parameters<Config["components"][string]["render"]>[0],
  config: Config,
  library: SharedComponentLibrary,
  RenderTree: ComponentType<ComponentProps<typeof Render>>,
) {
  const stack = Array.isArray(metadata?.sharedComponentStack)
    ? metadata.sharedComponentStack.filter((item): item is string => typeof item === "string")
    : []
  const sharedComponent = Object.hasOwn(library, key) ? library[key] : undefined
  if (!sharedComponent) return createElement(Fragment)
  if (stack.includes(key)) {
    if (!isEditing) return createElement(Fragment)
    return (
      <p className="rounded border border-dashed p-2 text-sm">
        {`Circular Shared component reference: ${getSharedComponentTitle(sharedComponent, key)}`}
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
      const props: typeof node.props = {
        ...config.components[node.type]?.defaultProps,
        ...node.props,
        id: `${id}__${node.props.id}`,
      }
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
      config={{ ...config, components, root: undefined }}
      data={data}
      metadata={{ ...metadata, sharedComponentStack: [...stack, key] }}
    />
  )
  return isEditing && slots.size > 0 ? <SharedSlotOwner>{rendered}</SharedSlotOwner> : rendered
}

export function withSharedComponents(
  config: Config,
  library: SharedComponentLibrary,
  renderTree: ComponentType<ComponentProps<typeof Render>>,
): Config {
  const components: Config["components"] = { ...config.components }
  const categories: NonNullable<Config["categories"]> = {
    ...config.categories,
    "Shared components": { title: "Shared components", components: Object.keys(library) },
  }
  const sharedConfig: Config = {
    ...config,
    components,
    categories,
  }

  for (const [key, sharedData] of Object.entries(library)) {
    const { fields, defaultProps } = getSharedInstanceProps(sharedData, sharedConfig)
    // In Puck 0.24, Puck fills declared slot fields before resolveData runs, so slot defaults
    // cannot be applied here without overwriting instance slots; supply only scalar defaults.
    // https://puckeditor.com/docs/api-reference/configuration/component-config#resolvedata
    const scalarDefaults = Object.fromEntries(
      Object.entries(defaultProps).filter(([prop]) => fields[prop]?.type !== "slot"),
    )

    components[key] = {
      label: getSharedComponentTitle(sharedData, key),
      fields,
      defaultProps,
      resolveData: (data) => ({ props: { ...scalarDefaults, ...data.props } }),
      render: (props): ReactElement =>
        renderSharedComponent(key, props, sharedConfig, library, renderTree),
    }
  }

  return sharedConfig
}
