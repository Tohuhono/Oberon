import { Render as PuckRender } from "@puckeditor/core"
import { DynamicTailwind } from "@tohuhono/ui/theme"
import type { PropsWithChildren } from "react"

import { Editor } from "./components/editor"
import { Images } from "./components/images"
import { Login } from "./components/login"
import { Menu } from "./components/menu"
import { Pages } from "./components/pages"
import { Preview } from "./components/preview"
import { withSharedComponents } from "./components/shared-component-render"
import { SharedComponents } from "./components/shared-components"
import { Site } from "./components/site"
import { Users } from "./components/users"
import { useOberonClient, useOberonNavigation } from "./hooks/use-oberon"
import type { OberonClientConfig } from "./lib/dtd"
import { getTitle } from "./lib/utils"

export { useOberonImages } from "./hooks/use-oberon-images"

const previewConfig = {
  root: {
    render: ({ children }: PropsWithChildren) => (
      <>
        <DynamicTailwind />
        {children}
      </>
    ),
  },
}

export function OberonClient({ config }: { config: OberonClientConfig }) {
  const context = useOberonClient()
  const { action, data, slug } = context
  const { notFound } = useOberonNavigation()

  if (action === "login") {
    return <Login key={JSON.stringify([data.email, data.token])} {...data} />
  }

  if (action === "edit") {
    return (
      <Editor
        component={data}
        config={withSharedComponents(
          data.type === "shared" ? { ...config, root: undefined } : config,
          context.sharedComponents,
          PuckRender,
        )}
        sharedComponents={context.sharedComponents}
        returnTo={context.returnTo}
      />
    )
  }

  if (action === "preview") {
    return (
      <Preview
        component={data}
        config={withSharedComponents(
          data.type === "shared"
            ? { ...config, root: previewConfig.root }
            : { ...previewConfig, ...config },
          context.sharedComponents,
          PuckRender,
        )}
      />
    )
  }

  if (action === "library") {
    const library = Object.fromEntries(data.map((item) => [item.key, item.data]))
    return (
      <SharedComponents
        sharedComponents={data}
        config={withSharedComponents(config, library, PuckRender)}
      />
    )
  }

  if (["users", "images", "pages", "site"].includes(action)) {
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
            {action === "users" && <Users users={data} />}
            {action === "images" && <Images images={data} />}
            {action === "pages" && <Pages pages={data} />}
            {action === "site" && <Site config={data} />}
          </div>
        </div>
      </>
    )
  }

  return notFound()
}
