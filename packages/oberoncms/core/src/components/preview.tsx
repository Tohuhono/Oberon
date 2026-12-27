import { Render, type Config, type FieldTransforms } from "@puckeditor/core"
import { Spinner } from "@tohuhono/ui/spinner"
import { DynamicTailwind } from "@tohuhono/ui/theme"
import { createElement, Fragment, type PropsWithChildren } from "react"

import { useComponentDocument } from "../hooks/use-components"
import { useLocalData } from "../hooks/use-local-data"
import { useOberonNavigation } from "../hooks/use-oberon"
import type { OberonClientConfig, OberonEditorComponent } from "../lib/dtd"
import { mergeFieldTransforms } from "../lib/rich-text-render"

const previewRoot = {
  render: ({ children }: PropsWithChildren) => createElement(Fragment, null, children),
}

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
        fieldTransforms={mergeFieldTransforms(config.fieldTransforms)}
      />
    </>
  )
}

export function PreviewView({
  slug,
  revisionId,
  config,
}: {
  slug: string
  revisionId?: string
  config: OberonClientConfig
}) {
  const { notFound } = useOberonNavigation()
  const {
    component,
    config: previewConfig,
    isPending,
    isNotFound,
  } = useComponentDocument({ slug, revisionId, config, mode: "preview", previewRoot })

  if (isNotFound) return notFound()
  if (isPending) return <Spinner />
  if (!component || !previewConfig) return null

  return <Preview component={component} config={previewConfig} />
}
