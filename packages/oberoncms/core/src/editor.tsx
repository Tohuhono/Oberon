import { Render as PuckRender } from "@puckeditor/core"
import { useQuery } from "@tanstack/react-query"
import { useMemo, createElement, Fragment, type PropsWithChildren } from "react"

import { CustomComponents } from "./components/custom-components"
import { Editor } from "./components/editor"
import { Images } from "./components/images"
import { Login } from "./components/login"
import { Menu } from "./components/menu"
import { Pages } from "./components/pages"
import { Preview } from "./components/preview"
import { QueryStatus } from "./components/query-status"
import { Releases } from "./components/releases"
import { withSharedComponents } from "./components/shared-components/render"
import { Site } from "./components/site"
import { Users } from "./components/users"
import { useOberonClient, useOberonNavigation } from "./hooks/use-oberon"
import type { OberonClientConfig } from "./lib/dtd"
import { rpc } from "./lib/rpc-client"
import { getTitle } from "./lib/utils"

export { useOberonImages } from "./hooks/use-oberon-images"

const previewConfig = {
  root: {
    render: ({ children }: PropsWithChildren) => createElement(Fragment, null, children),
  },
}

export function OberonClient({ config }: { config: OberonClientConfig }) {
  const context = useOberonClient()
  const { action, slug } = context
  const { notFound } = useOberonNavigation()

  if (action === "login") {
    const { data } = context
    return <Login key={JSON.stringify([data.email, data.token])} {...data} />
  }

  if (action === "edit" || action === "preview")
    return (
      <DocumentView
        config={config}
        action={action}
        slug={slug}
        revisionId={context.revisionId}
        returnTo={context.returnTo}
      />
    )
  if (["users", "images", "pages", "site", "library", "releases"].includes(action)) {
    return (
      <>
        {/* TODO fix path to be dynamic */}
        <Menu title={getTitle(action, slug)} path={`/cms/${action}`} />
        <div className="flex w-full justify-center">
          <div
            className="
              prose w-full rounded-sm bg-card p-3 pb-10 text-card-foreground
              lg:prose-lg lg:p-5 lg:pb-10
              dark:prose-invert
            "
          >
            {action === "users" && <Users />}
            {action === "images" && <Images />}
            {action === "pages" && <Pages />}
            {action === "site" && <Site />}
            {action === "library" && <CustomComponents />}
            {action === "releases" && <Releases />}
          </div>
        </div>
      </>
    )
  }

  return notFound()
}

function DocumentView({
  action,
  slug,
  revisionId,
  returnTo,
  config,
}: {
  action: "edit" | "preview"
  slug: string
  revisionId?: string
  returnTo: string | null
  config: OberonClientConfig
}) {
  const { notFound } = useOberonNavigation()
  const document = useQuery(rpc.components.document.queryOptions({ input: { slug, revisionId } }))
  const shared = useQuery(rpc.components.shared.queryOptions())
  const releases = useQuery(rpc.releases.list.queryOptions({ enabled: action === "edit" }))
  const history = useQuery(
    rpc.revisions.list.queryOptions({
      input: { componentKey: document.data?.key ?? "" },
      enabled: action === "edit" && !!document.data,
    }),
  )
  const componentType = document.data?.type
  const library = shared.data
  const editorConfig = useMemo(
    () =>
      library &&
      withSharedComponents(config, library, PuckRender, {
        mode: action,
        componentType,
        previewRoot: action === "preview" ? previewConfig.root : undefined,
      }),
    [config, library, action, componentType],
  )
  if (!document.isFetchedAfterMount && document.isFetching) return <QueryStatus query={document} />
  if (!document.data) return document.isSuccess ? notFound() : <QueryStatus query={document} />
  if (!library || !editorConfig) return <QueryStatus query={shared} />
  const data = document.data
  const queries = action === "edit" ? [document, shared, history, releases] : [document, shared]
  const denied = queries.find(
    (query) => query.error && "status" in query.error && query.error.status === 403,
  )
  if (denied) return <QueryStatus query={denied} />
  const failed = queries.find((query) => query.isError)
  if (action === "edit") {
    return (
      <>
        {failed && <QueryStatus query={failed} />}
        <Editor
          component={data}
          revisions={history.isSuccess ? history.data : []}
          releases={
            releases.isSuccess ? releases.data.filter((release) => release.status === "open") : []
          }
          config={editorConfig}
          sharedComponents={library}
          returnTo={returnTo}
        />
      </>
    )
  }

  if (failed) return <QueryStatus query={failed} />
  if (action === "preview") {
    return <Preview component={data} config={editorConfig} />
  }
}
