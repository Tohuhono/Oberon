import { createUsePuck, type Data } from "@puckeditor/core"

import type { SharedComponentData } from "../lib/dtd"

// Puck 0.24 records undo/redo history only for appState.data mutations, not separate React state.
// Store Shared component settings on root.props so name and exposure edits participate in history.
// https://puckeditor.com/docs/api-reference/functions/use-puck
const settingsKey = "oberonSharedComponent"
const emptySettings: Omit<SharedComponentData, "tree"> = {
  name: "",
  exposures: [],
  defaults: {},
}

const usePuck = createUsePuck()

function getSharedComponentSettings(
  rootProps?: Data["root"]["props"] & { [settingsKey]?: Omit<SharedComponentData, "tree"> },
): Omit<SharedComponentData, "tree"> {
  return rootProps?.[settingsKey] ?? emptySettings
}

export function withSharedComponentSettings(
  tree: Data,
  settings: Omit<SharedComponentData, "tree">,
): Data {
  const props = { ...tree.root.props, [settingsKey]: settings }
  return { ...tree, root: { ...tree.root, props } }
}

export function readSharedComponentDraft(data: Data): SharedComponentData {
  const rootProps: Record<string, unknown> = data.root.props ?? {}
  const { [settingsKey]: _settings, ...props } = rootProps
  return {
    ...getSharedComponentSettings(data.root.props),
    tree: { ...data, root: { ...data.root, props } },
  }
}

export function useSharedComponentSettings() {
  const settings = usePuck((state) => getSharedComponentSettings(state.appState.data.root.props))
  const dispatch = usePuck((state) => state.dispatch)
  const updateSettings = (changes: Partial<Omit<SharedComponentData, "tree">>) => {
    dispatch({
      type: "setData",
      data: (previous) =>
        withSharedComponentSettings(previous, {
          ...getSharedComponentSettings(previous.root.props),
          ...changes,
        }),
      recordHistory: true,
    })
  }
  return { settings, updateSettings }
}
