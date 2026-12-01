"use client"

import { createUsePuck } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { Switch } from "@tohuhono/ui/switch"

import type { PageData, SharedExposure } from "../lib/dtd"
import {
  createSharedExposureKey,
  getExposureField,
  getSharedComponentExposures,
  indexSharedTree,
  isSharedEditorComponent,
} from "../lib/shared-components"

const usePuck = createUsePuck()

export function SharedExposurePanel() {
  const selectedItem = usePuck((state) => state.selectedItem)
  const currentData = usePuck((state) => state.appState.data)
  const config = usePuck((state) => state.config)
  const dispatch = usePuck((state) => state.dispatch)
  const exposures = getSharedComponentExposures(currentData)
  const { nodes, owned } = indexSharedTree(currentData, exposures, config)
  const selectedId = selectedItem?.props.id
  const component = selectedItem ? config.components[selectedItem.type] : undefined
  const selectedIsOwned = selectedId !== undefined && owned.has(selectedId)
  const fields =
    selectedIsOwned || (selectedItem && isSharedEditorComponent(selectedItem.type))
      ? []
      : Object.entries(component?.fields ?? {}).filter(([prop]) => prop !== "id" && prop !== "puck")
  const selectedExposures = new Map(
    exposures.filter(({ nodeId }) => nodeId === selectedId).map((item) => [item.prop, item]),
  )

  const updateExposures = (nextExposures: SharedExposure[]) => {
    const root: PageData["root"] = {
      ...currentData.root,
      props: {
        ...currentData.root.props,
        exposures: nextExposures,
      },
    }
    dispatch({
      type: "replaceRoot",
      root,
      recordHistory: true,
    })
  }

  const removeExposure = (key: string) => {
    updateExposures(exposures.filter((item) => item.key !== key))
  }

  return (
    <section className="mt-6 border-t pt-4">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Shared or per instance</h3>
        <span className="rounded-full bg-muted px-2 py-1 text-xs">{exposures.length} exposed</span>
      </header>
      <p className="mt-2 text-xs text-muted-foreground">
        Keep design shared. Expose only the props each instance can change. Source values become
        insertion defaults.
      </p>
      {selectedItem ? (
        <div className="mt-4 space-y-2">
          {selectedIsOwned && (
            <p className="text-xs text-muted-foreground">
              Each instance owns the contents of this exposed slot.
            </p>
          )}
          {fields.map(([prop, { label: fieldLabel, type }]) => {
            const exposure = selectedExposures.get(prop)
            const label = fieldLabel || prop

            return (
              <div key={prop} className="rounded border p-3">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>{label}</span>
                  <Switch
                    aria-label={`Expose ${label}`}
                    checked={Boolean(exposure)}
                    onCheckedChange={(checked) => {
                      if (checked && selectedId) {
                        updateExposures([
                          ...exposures,
                          {
                            key: createSharedExposureKey(prop),
                            nodeId: selectedId,
                            prop,
                            label,
                          },
                        ])
                      } else if (exposure) {
                        removeExposure(exposure.key)
                      }
                    }}
                  />
                </label>
                <p className="mt-1 text-xs text-muted-foreground">
                  {exposure
                    ? type === "slot"
                      ? "Children belong to each instance"
                      : "Editable on each instance"
                    : "Shared across all instances"}
                </p>
                {exposure && (
                  <div className="mt-3 space-y-1">
                    <label className="text-xs" htmlFor={`shared-prop-label-${exposure.key}`}>
                      Prop label
                    </label>
                    <Input
                      id={`shared-prop-label-${exposure.key}`}
                      value={exposure.label}
                      onChange={(event) =>
                        updateExposures(
                          exposures.map((item) =>
                            item.key === exposure.key
                              ? { ...item, label: event.currentTarget.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Renaming keeps existing instance values.
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Select a component to manage its props.
        </p>
      )}
      <div className="mt-5 space-y-2">
        <h4 className="text-sm font-medium">All Exposed props</h4>
        {exposures.map((exposure) => {
          const node = nodes.get(exposure.nodeId)
          const field =
            node && !owned.has(exposure.nodeId) && getExposureField(node, exposure.prop, config)

          return (
            <div key={exposure.key} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {exposure.label}{" "}
                <span className="text-muted-foreground">
                  {field ? `(${field.type})` : "(target unavailable)"}
                </span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => removeExposure(exposure.key)}>
                Remove
              </Button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
