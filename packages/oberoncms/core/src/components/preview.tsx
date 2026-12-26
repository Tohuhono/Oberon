import { Render, type Config, type FieldTransforms } from "@puckeditor/core"
import { useQuery } from "@tanstack/react-query"
import { Spinner } from "@tohuhono/ui/spinner"
import { DynamicTailwind } from "@tohuhono/ui/theme"
import { createElement, Fragment, useMemo, type PropsWithChildren } from "react"

import { useLocalData } from "../hooks/use-local-data"
import { useOberonNavigation } from "../hooks/use-oberon"
import type { OberonClientConfig, OberonEditorComponent } from "../lib/dtd"
import { mergeFieldTransforms } from "../lib/rich-text-render"
import { rpc } from "../lib/rpc-client"
import { withSharedComponents } from "./shared-components/render"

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
  const document = useQuery(rpc.components.document.queryOptions({ input: { slug, revisionId } }))
  const shared = useQuery(rpc.components.shared.queryOptions())
  const componentKey = document.data?.key
  const componentType = document.data?.type
  const library = shared.data
  const previewConfig = useMemo(
    () =>
      library &&
      withSharedComponents(config, library, Render, {
        mode: "preview",
        componentKey,
        componentType,
        previewRoot,
      }),
    [config, library, componentKey, componentType],
  )

  if (document.isSuccess && !document.data) return notFound()
  if (document.isPending || shared.isPending) return <Spinner />
  if (!document.data || !previewConfig) return null

  return <Preview component={document.data} config={previewConfig} />
}
