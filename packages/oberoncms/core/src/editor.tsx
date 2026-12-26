import { CustomComponents } from "./components/custom-components"
import { Editor } from "./components/editor"
import { Images } from "./components/images"
import { Login } from "./components/login"
import { Menu } from "./components/menu"
import { Pages } from "./components/pages"
import { PreviewView } from "./components/preview"
import { Releases } from "./components/releases"
import { Site } from "./components/site"
import { Users } from "./components/users"
import { useOberonClient, useOberonNavigation } from "./hooks/use-oberon"
import type { OberonClientConfig } from "./lib/dtd"
import { getTitle } from "./lib/utils"

export { useOberonImages } from "./hooks/use-oberon-images"

export function OberonClient({ config }: { config: OberonClientConfig }) {
  const context = useOberonClient()
  const { action, slug } = context
  const { notFound } = useOberonNavigation()

  if (action === "login") {
    const { data } = context
    return <Login key={JSON.stringify([data.email, data.token])} {...data} />
  }

  if (action === "edit") {
    return <Editor config={config} slug={slug} returnTo={context.returnTo} />
  }

  if (action === "preview") {
    return <PreviewView config={config} slug={slug} revisionId={context.revisionId} />
  }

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
