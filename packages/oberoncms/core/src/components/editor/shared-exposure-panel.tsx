"use client"

import { createUsePuck } from "@puckeditor/core"
import { Button } from "@tohuhono/ui/button"
import { Input } from "@tohuhono/ui/input"
import { Switch } from "@tohuhono/ui/switch"

import type { PageData, SharedExposure } from "../../lib/dtd"
import {
  getExposableFields,
  getExposureField,
  getSharedComponentExposures,
  indexSharedTree,
  removeSharedExposure,
  renameSharedExposure,
  toggleSharedExposure,
} from "../../lib/shared-components"

const usePuck = createUsePuck()

function useSharedExposures() {
  const selectedItem = usePuck((state) => state.selectedItem)
  const currentData = usePuck((state) => state.appState.data)
  const config = usePuck((state) => state.config)
  const dispatch = usePuck((state) => state.dispatch)
  const exposures = getSharedComponentExposures(currentData)
  const nodes = indexSharedTree(currentData, config)
  const selectedId = selectedItem?.props.id
  const fields = selectedItem ? getExposableFields(selectedItem, config) : []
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

  const toggleExposure = (prop: string, label: string, checked: boolean) => {
    if (!selectedId) return
    updateExposures(toggleSharedExposure(exposures, { nodeId: selectedId, prop, label }, checked))
  }

  const renameExposure = (key: string, label: string) => {
    updateExposures(renameSharedExposure(exposures, key, label))
  }

  const removeExposure = (key: string) => {
    updateExposures(removeSharedExposure(exposures, key))
  }

  const exposureSummaries = exposures.map((exposure) => {
    const node = nodes.get(exposure.nodeId)
    const field = node && getExposureField(node, exposure.prop, config)
    return {
      key: exposure.key,
      label: exposure.label,
      fieldType: field?.type,
    }
  })

  return {
    hasSelectedItem: Boolean(selectedItem),
    fields,
    selectedExposures,
    exposureSummaries,
    toggleExposure,
    renameExposure,
    removeExposure,
  }
}

function ExposureFieldControl({
  label,
  fieldType,
  exposure,
  onToggle,
  onRename,
}: {
  label: string
  fieldType: string
  exposure: SharedExposure | undefined
  onToggle: (checked: boolean) => void
  onRename: (label: string) => void
}) {
  return (
    <div className="rounded border p-3">
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>{label}</span>
        <Switch
          aria-label={`Expose ${label}`}
          checked={Boolean(exposure)}
          onCheckedChange={onToggle}
        />
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        {exposure
          ? fieldType === "slot"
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
            onChange={(event) => onRename(event.currentTarget.value)}
          />
          <p className="text-xs text-muted-foreground">Renaming keeps existing instance values.</p>
        </div>
      )}
    </div>
  )
}

function ExposedPropsList({
  exposures,
  onRemove,
}: {
  exposures: Array<{ key: string; label: string; fieldType: string | undefined }>
  onRemove: (key: string) => void
}) {
  return (
    <div className="mt-5 space-y-2">
      <h4 className="text-sm font-medium">All Exposed props</h4>
      {exposures.map(({ key, label, fieldType }) => (
        <div key={key} className="flex items-center justify-between gap-2 text-sm">
          <span>
            {label}{" "}
            <span className="text-muted-foreground">
              {fieldType ? `(${fieldType})` : "(target unavailable)"}
            </span>
          </span>
          <Button size="sm" variant="ghost" onClick={() => onRemove(key)}>
            Remove
          </Button>
        </div>
      ))}
    </div>
  )
}

export function SharedExposurePanel() {
  const {
    hasSelectedItem,
    fields,
    selectedExposures,
    exposureSummaries,
    toggleExposure,
    renameExposure,
    removeExposure,
  } = useSharedExposures()

  return (
    <section className="mt-6 border-t pt-4">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Shared or per instance</h3>
        <span className="rounded-full bg-muted px-2 py-1 text-xs">
          {exposureSummaries.length} exposed
        </span>
      </header>
      <p className="mt-2 text-xs text-muted-foreground">
        Keep design shared. Expose only the props each instance can change. Source values become
        insertion defaults.
      </p>
      {hasSelectedItem ? (
        <div className="mt-4 space-y-2">
          {fields.map(([prop, { label: fieldLabel, type }]) => {
            const exposure = selectedExposures.get(prop)
            const label = fieldLabel || prop

            return (
              <ExposureFieldControl
                key={prop}
                label={label}
                fieldType={type}
                exposure={exposure}
                onToggle={(checked) => toggleExposure(prop, label, checked)}
                onRename={(nextLabel) => exposure && renameExposure(exposure.key, nextLabel)}
              />
            )
          })}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Select a component to manage its props.
        </p>
      )}
      <ExposedPropsList exposures={exposureSummaries} onRemove={removeExposure} />
    </section>
  )
}
