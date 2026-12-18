import { type PropsWithChildren } from "react"

import { OberonClientProvider } from "./components/provider"
import type {
  AdapterActionGroup,
  ClientAction,
  OberonAdapter,
  OberonClientContext,
  OberonClientContextRequest,
  OberonPageMeta,
  OberonQueryParams,
  OberonServerActions,
} from "./lib/dtd"
import { ResponseError } from "./lib/dtd"
import {
  getSharedComponentLibrary,
  isSharedComponentKey,
  listSharedComponents,
} from "./lib/shared-components"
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

async function listPageMeta(
  adapter: Pick<OberonAdapter, "listPages" | "listComponents">,
): Promise<OberonPageMeta[]> {
  const [allPages, pageComponents] = await Promise.all([
    adapter.listPages(),
    adapter.listComponents("page"),
  ])
  const byKey = new Map(pageComponents.map((component) => [component.key, component]))
  const items: OberonPageMeta[] = []
  for (const page of allPages) {
    const component = byKey.get(page.componentKey)
    if (component && component.type === "page") {
      items.push({ ...component, type: "page", path: page.path })
    }
  }
  return items.sort((a, b) => a.path.localeCompare(b.path))
}

async function resolveTargetComponent(
  adapter: Pick<OberonAdapter, "getPageByPath" | "getComponent">,
  slug: string,
) {
  if (isSharedComponentKey(slug)) {
    const component = await adapter.getComponent({ key: slug })
    return component ? { component, path: undefined } : null
  }

  const page = await adapter.getPageByPath({ path: slug })
  if (!page) return null
  const component = await adapter.getComponent({ key: page.componentKey })
  return component ? { component, path: page.path } : null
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
    case "edit": {
      await adapter.will({ action: "releases", permission: "read" })
      const resolved = await resolveTargetComponent(adapter, slug)
      if (!resolved) {
        return adapter.notFound()
      }
      const [revision, revisions, sharedComponents, releases] = await Promise.all([
        adapter.getRevision({
          componentKey: resolved.component.key,
          revisionId: resolved.component.latestRevisionId,
        }),
        adapter.listRevisions({ componentKey: resolved.component.key }),
        getSharedComponentLibrary(adapter),
        adapter.listReleases(),
      ])
      if (!revision) {
        return adapter.notFound()
      }
      return {
        action,
        slug,
        data: {
          ...resolved.component,
          data: revision.data,
          revisionId: revision.revisionId,
          path: resolved.path,
        },
        sharedComponents,
        revisions,
        releases: releases.filter((release) => release.status === "open"),
        returnTo: pageEditorReturnPath(searchParams.returnTo),
      }
    }
    case "preview": {
      const resolved = await resolveTargetComponent(adapter, slug)
      if (!resolved) {
        return adapter.notFound()
      }
      const targetRevisionId =
        typeof searchParams.revision === "string" && searchParams.revision
          ? searchParams.revision
          : resolved.component.latestRevisionId
      const [revision, sharedComponents] = await Promise.all([
        adapter.getRevision({
          componentKey: resolved.component.key,
          revisionId: targetRevisionId,
        }),
        getSharedComponentLibrary(adapter),
      ])
      if (!revision) {
        return adapter.notFound()
      }
      return {
        action,
        slug,
        data: {
          ...resolved.component,
          data: revision.data,
          revisionId: revision.revisionId,
          path: resolved.path,
        },
        sharedComponents,
      }
    }
    case "users":
      return {
        action,
        slug,
        data: await adapter.getAllUsers(),
      }
    case "images":
      return {
        action,
        slug,
        data: await adapter.getAllImages(),
      }
    case "site":
      return {
        action,
        slug,
        data: await adapter.getConfig(),
      }
    case "pages":
      return {
        action,
        slug,
        data: (await adapter.listPages()).toSorted((a, b) => a.path.localeCompare(b.path)),
      }
    case "library":
      return {
        action,
        slug,
        data: await listSharedComponents(adapter),
      }
    case "releases": {
      await adapter.will({ action: "components", permission: "read" })
      const [releases, pages, sharedComponents] = await Promise.all([
        adapter.listReleases(),
        listPageMeta(adapter),
        listSharedComponents(adapter),
      ])
      return {
        action,
        slug,
        data: { releases, pages, sharedComponents },
      }
    }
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
  actions,
  path,
  searchParams,
  ClientProvider = OberonClientProvider,
}: PropsWithChildren<{
  adapter: OberonAdapter
  actions: OberonServerActions
  path: string[]
  searchParams: OberonQueryParams
  ClientProvider?: typeof OberonClientProvider
}>) {
  const context = await getOberonClientContext({ adapter, path, searchParams })

  return (
    <ClientProvider serverActions={actions} context={context}>
      {children}
    </ClientProvider>
  )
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
