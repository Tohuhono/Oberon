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
  isSharedComponentKey,
  readSharedComponentMetadata,
  withSharedComponentMetadata,
} from "../lib/shared-components"
import { SharedSlot, SharedSlotOwner } from "./editor/shared-slot"

function isRenderedSlot(value: unknown): value is SlotComponent {
  return typeof value === "function"
}

function renderSharedComponent(
  key: string,
  {
    id,
    puck: { metadata, isEditing },
    ...values
  }: Parameters<Config["components"][string]["render"]>[0],
  config: Config,
  fallbackLibrary: SharedComponentLibrary,
  RenderTree: ComponentType<ComponentProps<typeof Render>>,
) {
  const {
    sharedComponents: library,
    sharedComponentStack: stack,
    showUnavailableSharedContent,
  } = readSharedComponentMetadata(metadata, fallbackLibrary)
  const showUnavailable = isEditing || showUnavailableSharedContent
  const sharedComponent = Object.hasOwn(library, key) ? library[key] : undefined
  if (!sharedComponent || stack.includes(key)) {
    if (!showUnavailable) return createElement(Fragment)
    return (
      <p className="rounded border border-dashed p-2 text-sm">
        {sharedComponent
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
      config={{ ...config, components, root: undefined }}
      data={data}
      metadata={withSharedComponentMetadata(metadata, {
        showUnavailableSharedContent: showUnavailable,
        sharedComponentStack: [...stack, key],
      })}
    />
  )
  return isEditing && slots.size > 0 ? <SharedSlotOwner>{rendered}</SharedSlotOwner> : rendered
}

export function withSharedComponents(
  config: Config,
  library: SharedComponentLibrary,
  renderTree: ComponentType<ComponentProps<typeof Render>>,
  options?: { data?: Data | null },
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

  if (options?.data) {
    const missing = new Set<string>()
    const collectMissing = (tree: Data) => {
      walkTree(migrate(tree, sharedConfig), sharedConfig, (content) => {
        for (const node of content) {
          if (isSharedComponentKey(node.type) && !Object.hasOwn(library, node.type)) {
            missing.add(node.type)
          }
        }
      })
    }
    collectMissing(options.data)
    for (const sharedData of Object.values(library)) {
      collectMissing(sharedData)
    }
    if (missing.size > 0) {
      for (const key of missing) {
        components[key] = {
          label: "Unavailable Shared component",
          render: () => (
            <p className="rounded border border-dashed p-2 text-sm">Shared component unavailable</p>
          ),
        }
      }
      categories["Unavailable Shared components"] = {
        visible: false,
        components: [...missing],
      }
    }
  }

  return sharedConfig
}
