"use client"

import { createUsePuck } from "@puckeditor/core"
import { Input } from "@tohuhono/ui/input"
import { Switch } from "@tohuhono/ui/switch"

import type { PageData, SharedExposure } from "../../lib/dtd"
import {
  getExposableFields,
  getSharedComponentExposures,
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

  return {
    hasSelectedItem: Boolean(selectedItem),
    fields,
    selectedExposures,
    toggleExposure,
    renameExposure,
  }
}

function ExposureFieldControl({
  label,
  exposure,
  onToggle,
  onRename,
}: {
  label: string
  exposure: SharedExposure | undefined
  onToggle: (checked: boolean) => void
  onRename: (label: string) => void
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 text-sm">
      <label htmlFor={exposure ? `shared-prop-label-${exposure.key}` : undefined}>{label}</label>
      {exposure && (
        <Input
          aria-label={`Exposed ${label} label`}
          id={`shared-prop-label-${exposure.key}`}
          value={exposure.label}
          onChange={(event) => onRename(event.currentTarget.value)}
        />
      )}
      <Switch
        aria-label={`Expose ${label}`}
        checked={Boolean(exposure)}
        onCheckedChange={onToggle}
      />
    </div>
  )
}

export function SharedExposurePanel() {
  const { hasSelectedItem, fields, selectedExposures, toggleExposure, renameExposure } =
    useSharedExposures()

  return (
    <section className="mt-6 border-t pt-4">
      <h3 className="font-semibold">Expose props</h3>
      {hasSelectedItem && (
        <div className="mt-3">
          {fields.map(([prop, { label: fieldLabel }]) => {
            const exposure = selectedExposures.get(prop)
            const label = fieldLabel || prop

            return (
              <ExposureFieldControl
                key={prop}
                label={label}
                exposure={exposure}
                onToggle={(checked) => toggleExposure(prop, label, checked)}
                onRename={(nextLabel) => exposure && renameExposure(exposure.key, nextLabel)}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
