"use client"

import { FieldLabel } from "@puckeditor/core"
import { lazy, Suspense } from "react"

const LazyTailwindClassEditor = lazy(() =>
  import("@tohuhono/ui/tailwind-class-editor").then((mod) => ({
    default: mod.TailwindClassEditor,
  })),
)

export function TailwindClassEditorField({
  label,
  value,
  onChange,
  placeholder,
  readOnly,
}: {
  label: string
  value: string | undefined
  onChange: (value: string) => void
  placeholder?: string
  readOnly?: boolean
}) {
  return (
    <FieldLabel label={label} readOnly={readOnly} el="div">
      <Suspense fallback={null}>
        <LazyTailwindClassEditor
          value={value ?? ""}
          onChange={onChange}
          placeholder={placeholder}
          disabled={readOnly}
        />
      </Suspense>
    </FieldLabel>
  )
}
