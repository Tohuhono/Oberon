import { type PropsWithChildren } from "react"

import { createActionHandler } from "./adapter/rpc"
import { OberonClientProvider } from "./components/provider"
import type {
  AdapterActionGroup,
  ClientAction,
  OberonAdapter,
  OberonClientContext,
  OberonClientContextRequest,
  OberonQueryParams,
} from "./lib/dtd"
import { ResponseError } from "./lib/dtd"
import { parseClientAction, resolveSlug } from "./lib/utils"

function pageEditorReturnPath(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\/cms\/edit\/(?:[0-9a-zA-Z_.-]+(?:\/[0-9a-zA-Z_.-]+)*)?$/u.test(value)
  ) {
    return null
  }

  return value.split("/").some((segment) => segment === "." || segment === "..") ? null : value
}

async function getContext(
  adapter: OberonAdapter,
  action: ClientAction,
  slug: string,
  searchParams: OberonQueryParams,
): Promise<OberonClientContext> {
  switch (action) {
    case "login":
      return {
        action,
        slug,
        data: {
          callbackUrl: typeof searchParams.callbackUrl === "string" ? searchParams.callbackUrl : "",
          email: typeof searchParams.email === "string" ? searchParams.email : "",
          token: typeof searchParams.token === "string" ? searchParams.token : "",
        },
      }
    case "edit":
    case "preview": {
      if (action === "edit") await adapter.will({ action: "releases", permission: "read" })
      const revisionId =
        (action === "preview" &&
          typeof searchParams.revision === "string" &&
          searchParams.revision) ||
        undefined
      const document = await createActionHandler(adapter).components.document({ slug, revisionId })
      if (!document) return adapter.notFound()
      return { action, slug, revisionId, returnTo: pageEditorReturnPath(searchParams.returnTo) }
    }
    case "releases":
      await adapter.will({ action: "components", permission: "read" })
      return { action, slug }
    default:
      return { action, slug }
  }
}

function getActionGroup(action: Exclude<ClientAction, "login">): AdapterActionGroup {
  if (action === "edit" || action === "preview" || action === "library" || action === "pages") {
    return "components"
  }
  return action
}

export async function OberonProvider({
  children,
  adapter,
  path,
  searchParams,
  ClientProvider = OberonClientProvider,
}: PropsWithChildren<{
  adapter: OberonAdapter
  path: string[]
  searchParams: OberonQueryParams
  ClientProvider?: typeof OberonClientProvider
}>) {
  const context = await getOberonClientContext({ adapter, path, searchParams })

  return <ClientProvider context={context}>{children}</ClientProvider>
}

export async function getOberonClientContext({
  adapter,
  path,
  searchParams,
}: OberonClientContextRequest & { adapter: OberonAdapter }) {
  const action = parseClientAction(path[0])

  if (!action) {
    if (path[0] === undefined) {
      return adapter.redirect({ href: "/cms/pages" })
    }

    return adapter.notFound()
  }

  const slug = resolveSlug(path.slice(1))

  if (action !== "login" && !(await adapter.can({ action: "site" }))) {
    return adapter.redirect({ href: `/cms/login?callbackUrl=/cms/${path.join("/")}` })
  }

  if (
    action !== "login" &&
    !(await adapter.can({
      action: getActionGroup(action),
      permission: action === "edit" || action === "preview" ? "write" : "read",
    }))
  ) {
    throw new ResponseError("You do not have permission to perform this action")
  }

  return await getContext(adapter, action, slug, searchParams)
}
