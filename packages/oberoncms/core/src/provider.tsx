import { type PropsWithChildren } from "react"

import { OberonClientProvider } from "./components/provider"
import type {
  AdapterActionGroup,
  ClientAction,
  OberonAdapter,
  OberonClientContext,
  OberonClientContextRequest,
  OberonEditorComponent,
  OberonPageMeta,
  OberonQueryParams,
  OberonServerActions,
  SharedComponentLibrary,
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

async function getReleasePreviewContext(
  adapter: OberonAdapter,
  slug: string,
  releaseId: string,
): Promise<OberonClientContext> {
  const release = await adapter.getRelease({ id: releaseId })
  if (!release) {
    return adapter.notFound()
  }

  const [allPages, allComponents] = await Promise.all([
    adapter.listPages(),
    adapter.listComponents(),
  ])

  const existingComponentKeys = new Set(allComponents.map((c) => c.key))
  const overlaidPages = allPages
    .filter((page) => existingComponentKeys.has(page.componentKey))
    .map((page) => {
      const stagedPath = release.entries[page.componentKey]?.path
      return {
        componentKey: page.componentKey,
        path: stagedPath ?? page.path,
      }
    })
    .sort((a, b) => a.path.localeCompare(b.path))

  const targetPage = overlaidPages.find((page) => page.path === slug)
  if (!targetPage) {
    return adapter.notFound()
  }

  const targetComponent = await adapter.getComponent({ key: targetPage.componentKey })
  if (!targetComponent) {
    return adapter.notFound()
  }

  const targetEntry = release.entries[targetComponent.key]
  let targetData = targetComponent.publishedData
  let targetRevisionId = targetComponent.publishedRevisionId

  if (targetEntry?.publication?.action === "unpublish") {
    return adapter.notFound()
  } else if (targetEntry?.publication?.action === "publish") {
    const rev = await adapter.getRevision({
      componentKey: targetComponent.key,
      revisionId: targetEntry.publication.revisionId,
    })
    if (!rev) return adapter.notFound()
    targetData = rev.data
    targetRevisionId = rev.revisionId
  }

  if (!targetData || !targetRevisionId) {
    return adapter.notFound()
  }

  const sharedComponents: SharedComponentLibrary = {}
  const sharedList = allComponents.filter((component) => component.type === "shared")
  await Promise.all(
    sharedList.map(async (shared) => {
      const entry = release.entries[shared.key]
      if (entry?.publication?.action === "unpublish") {
        return
      }
      if (entry?.publication?.action === "publish") {
        const rev = await adapter.getRevision({
          componentKey: shared.key,
          revisionId: entry.publication.revisionId,
        })
        if (rev) sharedComponents[shared.key] = rev.data
        return
      }
      if (shared.publishedRevisionId) {
        const published = await adapter.getPublishedComponent({ key: shared.key })
        if (published) sharedComponents[shared.key] = published.publishedData
      }
    }),
  )

  const editorComponent: OberonEditorComponent = {
    ...targetComponent,
    data: targetData,
    revisionId: targetRevisionId,
    path: targetPage.path,
  }

  return {
    action: "preview",
    slug,
    data: editorComponent,
    sharedComponents,
    release: {
      id: release.id,
      title: release.title,
      status: release.status,
      pages: overlaidPages,
    },
  }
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
      const resolved = await resolveTargetComponent(adapter, slug)
      if (!resolved) {
        return adapter.notFound()
      }
      const [revision, revisions, sharedComponents] = await Promise.all([
        adapter.getRevision({
          componentKey: resolved.component.key,
          revisionId: resolved.component.latestRevisionId,
        }),
        adapter.listRevisions({ componentKey: resolved.component.key }),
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
        revisions,
        returnTo: pageEditorReturnPath(searchParams.returnTo),
      }
    }
    case "preview": {
      if (typeof searchParams.release === "string" && searchParams.release) {
        return getReleasePreviewContext(adapter, slug, searchParams.release)
      }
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
        data: await listPageMeta(adapter),
      }
    case "library":
      return {
        action,
        slug,
        data: await listSharedComponents(adapter),
      }
    case "releases": {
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
  if (action === "edit" || action === "preview" || action === "library" || action === "releases") {
    return "pages"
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

  const loggedIn = await adapter.can({ action: "site" })

  if (!loggedIn && action !== "login") {
    return adapter.redirect({ href: `/cms/login?callbackUrl=/cms/${path.join("/")}` })
  }

  if (
    action !== "login" &&
    !(await adapter.can({
      action: getActionGroup(action),
      permission:
        action === "edit" || action === "preview" || action === "releases" ? "write" : "read",
    }))
  ) {
    throw new ResponseError("You do not have permission to perform this action")
  }

  return await getContext(adapter, action, slug, searchParams)
}
