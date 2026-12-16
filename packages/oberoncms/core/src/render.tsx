import {
  resolveAllData,
  type Config,
  type FieldTransforms,
  type Render as PuckClientRender,
} from "@puckeditor/core"
import { Render as PuckRender } from "@puckeditor/core/rsc"
import type { ComponentProps, ComponentType, PropsWithChildren } from "react"

import { withSharedComponents } from "./components/shared-components/render"
import type { OberonClientConfig, PageData, SharedComponentLibrary } from "./lib/dtd"
import { oberonFieldTransforms } from "./lib/rich-text-render"

export async function Render({
  data,
  config,
  sharedComponents = {},
  previewRelease,
  providers = [],
}: {
  data: PageData
  config: OberonClientConfig
  sharedComponents?: SharedComponentLibrary
  previewRelease?: { title: string }
  providers?: ComponentType<PropsWithChildren>[]
}) {
  const sharedConfig = withSharedComponents(config, sharedComponents, ResolvedPuckTree)

  return (
    <RenderProviders providers={providers}>
      {previewRelease && (
        <div
          className="
            flex flex-wrap items-center justify-between gap-2 border-b bg-muted px-4 py-2 text-sm
          "
        >
          <span className="font-medium">Previewing Release: {previewRelease.title}</span>
          <a
            href="/cms/api/release-preview?exit=1"
            className="rounded border bg-background px-3 py-1 text-xs font-medium hover:bg-accent"
          >
            Exit preview
          </a>
        </div>
      )}
      <ResolvedPuckTree data={data} config={sharedConfig} />
    </RenderProviders>
  )
}

function RenderProviders({
  providers,
  children,
}: PropsWithChildren<{ providers: ComponentType<PropsWithChildren>[] }>) {
  const [Provider, ...rest] = providers
  if (!Provider) {
    return children
  }

  return (
    <Provider>
      <RenderProviders providers={rest}>{children}</RenderProviders>
    </Provider>
  )
}

async function ResolvedPuckTree({
  config,
  data,
  metadata,
  fieldTransforms,
}: ComponentProps<typeof PuckClientRender> & {
  config: Config & { fieldTransforms?: FieldTransforms<Config> }
}) {
  const resolvedData = await resolveAllData(data, config, metadata)
  return (
    <PuckRender
      data={resolvedData}
      config={config}
      metadata={metadata}
      fieldTransforms={{
        ...oberonFieldTransforms,
        ...config.fieldTransforms,
        ...fieldTransforms,
      }}
    />
  )
}
