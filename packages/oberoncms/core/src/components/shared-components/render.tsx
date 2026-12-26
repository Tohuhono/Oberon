import {
  walkTree,
  type Config,
  type FieldTransforms,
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

import type {
  ComponentType as OberonComponentType,
  PageData,
  SharedComponentLibrary,
} from "../../lib/dtd"
import { mergeFieldTransforms } from "../../lib/rich-text-render"
import {
  getExposureField,
  getSharedComponentExposures,
  getSharedComponentTitle,
  getSharedInstanceProps,
} from "../../lib/shared-components"
import { SharedSlot, SharedSlotOwner } from "./slot"

function isRenderedSlot(value: unknown): value is SlotComponent {
  return typeof value === "function"
}

function resolveSharedRoot(
  root: Config["root"],
  options?: {
    mode?: "edit" | "preview" | "render"
    componentType?: OberonComponentType
    previewRoot?: Config["root"]
  },
) {
  const mode = options?.mode ?? "render"
  if (mode === "edit" && options?.componentType === "shared") return undefined
  if (mode === "preview") {
    return options?.componentType === "shared"
      ? options.previewRoot
      : (root ?? options?.previewRoot)
  }
  return root
}

function resolveSharedInstanceTree({
  sharedComponent,
  instanceId,
  values,
  config,
  isEditing,
}: {
  sharedComponent: PageData
  instanceId: string
  values: Record<string, unknown>
  config: Config
  isEditing: boolean
}) {
  const slots = new Map<string, Record<string, SlotComponent>>()
  const slotOwners = new Set<string>()
  const exposuresByNode = Map.groupBy(
    getSharedComponentExposures(sharedComponent),
    ({ nodeId }) => nodeId,
  )
  const data = walkTree(sharedComponent, config, (content) =>
    content.map((node) => {
      const props: typeof node.props = {
        ...config.components[node.type]?.defaultProps,
        ...node.props,
        id: `${instanceId}__${node.props.id}`,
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

  return { data, components, hasSlots: slots.size > 0 }
}

function wouldCreateSharedCycle(
  library: SharedComponentLibrary,
  candidateKey: string,
  targetKey: string,
  config: Config,
  visited = new Set<string>(),
): boolean {
  if (candidateKey === targetKey) return true
  if (visited.has(candidateKey)) return false
  visited.add(candidateKey)
  const data = Object.hasOwn(library, candidateKey) ? library[candidateKey] : undefined
  if (!data) return false
  const nestedKeys = new Set<string>()
  walkTree(data, config, (content) => {
    for (const node of content) {
      if (Object.hasOwn(library, node.type)) nestedKeys.add(node.type)
    }
    return content
  })
  return Array.from(nestedKeys).some((key) =>
    wouldCreateSharedCycle(library, key, targetKey, config, visited),
  )
}

function SharedComponentInstance({
  componentKey,
  rootComponentKey,
  instanceProps: {
    id,
    puck: { metadata, isEditing },
    ...values
  },
  config,
  library,
  RenderTree,
}: {
  componentKey: string
  rootComponentKey?: string
  instanceProps: Parameters<Config["components"][string]["render"]>[0]
  config: Config & { fieldTransforms?: FieldTransforms<Config> }
  library: SharedComponentLibrary
  RenderTree: ComponentType<ComponentProps<typeof Render>>
}): ReactElement {
  const stack = Array.isArray(metadata?.sharedComponentStack)
    ? metadata.sharedComponentStack.filter((item): item is string => typeof item === "string")
    : []
  const sharedComponent = Object.hasOwn(library, componentKey) ? library[componentKey] : undefined
  if (!sharedComponent) return createElement(Fragment)
  if (componentKey === rootComponentKey || stack.includes(componentKey)) {
    if (!isEditing) return createElement(Fragment)
    return (
      <p className="rounded border border-dashed p-2 text-sm">
        {`Circular Custom component reference: ${getSharedComponentTitle(sharedComponent, componentKey)}`}
      </p>
    )
  }

  const { data, components, hasSlots } = resolveSharedInstanceTree({
    sharedComponent,
    instanceId: id,
    values,
    config,
    isEditing,
  })
  const rendered = (
    <RenderTree
      config={{ ...config, components, root: undefined }}
      data={data}
      metadata={{ ...metadata, sharedComponentStack: [...stack, componentKey] }}
      fieldTransforms={mergeFieldTransforms(config.fieldTransforms)}
    />
  )

  return isEditing && hasSlots ? <SharedSlotOwner>{rendered}</SharedSlotOwner> : rendered
}

export function withSharedComponents<
  TConfig extends Config & { fieldTransforms?: FieldTransforms<Config> },
>(
  config: TConfig,
  library: SharedComponentLibrary,
  renderTree: ComponentType<ComponentProps<typeof Render>>,
  options?: {
    mode?: "edit" | "preview" | "render"
    componentKey?: string
    componentType?: OberonComponentType
    previewRoot?: Config["root"]
  },
): TConfig {
  const components: Config["components"] = { ...config.components }
  const rootComponentKey = options?.componentType === "shared" ? options.componentKey : undefined
  const sharedConfig: TConfig = {
    ...config,
    root: resolveSharedRoot(config.root, options),
    components,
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
      render: (props): ReactElement => (
        <SharedComponentInstance
          componentKey={key}
          rootComponentKey={rootComponentKey}
          instanceProps={props}
          config={sharedConfig}
          library={library}
          RenderTree={renderTree}
        />
      ),
    }
  }

  const libraryKeys = Object.keys(library)
  const excludedKeys = rootComponentKey
    ? libraryKeys.filter((key) =>
        wouldCreateSharedCycle(library, key, rootComponentKey, sharedConfig),
      )
    : []
  const excludedSet = new Set(excludedKeys)
  const visibleSharedKeys = libraryKeys.filter((key) => !excludedSet.has(key))

  sharedConfig.categories = {
    ...config.categories,
    "Custom components": { title: "Custom components", components: visibleSharedKeys },
    ...(excludedKeys.length > 0
      ? { _excludedSharedComponents: { visible: false, components: excludedKeys } }
      : undefined),
  }

  return sharedConfig
}
