import { Render, type Config, type FieldTransforms } from "@puckeditor/core"
import { DynamicTailwind } from "@tohuhono/ui/theme"

import { useLocalData } from "../hooks/use-local-data"
import type { OberonEditorComponent } from "../lib/dtd"
import { oberonFieldTransforms } from "../lib/rich-text-render"

export function Preview({
  component,
  config,
}: {
  component: OberonEditorComponent
  config: Config & { fieldTransforms?: FieldTransforms<Config> }
}) {
  const [draft] = useLocalData(component.key, config)
  const useDraft = component.revisionId === component.latestRevisionId
  const preview = useDraft ? (draft ?? component.data) : component.data

  return (
    <>
      <DynamicTailwind />
      <Render
        data={preview}
        config={config}
        fieldTransforms={{ ...oberonFieldTransforms, ...config.fieldTransforms }}
      />
    </>
  )
}
