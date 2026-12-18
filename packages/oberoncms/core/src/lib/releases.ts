import type {
  OberonAdapter,
  OberonHandler,
  OberonPageMapping,
  OberonRelease,
  OberonReleaseEntry,
  PageData,
  ReleaseListContextData,
  SharedComponentLibrary,
} from "./dtd"
import { listSharedComponents } from "./shared-components"

export const RELEASE_PREVIEW_COOKIE = "oberon_release_preview"

export function readReleasePreviewCookie(headers: Headers): string | null {
  const cookieHeader = headers.get("cookie")
  if (!cookieHeader) return null

  for (const part of cookieHeader.split(";")) {
    const [rawName, ...rawValueParts] = part.trim().split("=")
    if (rawName === RELEASE_PREVIEW_COOKIE) {
      const value = rawValueParts.join("=").trim()
      if (!value) return null
      try {
        return decodeURIComponent(value)
      } catch {
        return null
      }
    }
  }
  return null
}

function buildReleasePreviewCookie(releaseId: string | null) {
  if (!releaseId) {
    return `${RELEASE_PREVIEW_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  }
  return `${RELEASE_PREVIEW_COOKIE}=${encodeURIComponent(releaseId)}; Path=/; HttpOnly; SameSite=Lax`
}

export function getReleasePreviewHref(releaseId: string) {
  return `/cms/api/release-preview?release=${encodeURIComponent(releaseId)}`
}

async function getPublishedPageKeys(adapter: Pick<OberonAdapter, "listComponents">) {
  const components = await adapter.listComponents("page")
  return new Set(
    components
      .filter((component) => component.publishedRevisionId !== null)
      .map((component) => component.key),
  )
}

function resolveReleasePreviewPath(
  release: OberonRelease,
  pages: OberonPageMapping[],
  publishedPageKeys: Set<string>,
): string | null {
  const pathsByKey = new Map(pages.map((page) => [page.componentKey, page.path]))

  for (const [key, entry] of Object.entries(release.entries)) {
    const path = pathsByKey.get(key)
    if (!path || entry.publication?.action === "unpublish") continue
    if (entry.publication?.action === "publish" || publishedPageKeys.has(key)) {
      return entry.path ?? path
    }
  }

  const publishedPages = pages.filter(
    ({ componentKey }) =>
      publishedPageKeys.has(componentKey) &&
      release.entries[componentKey]?.publication?.action !== "unpublish",
  )
  return publishedPages.find((page) => page.path === "/")?.path ?? publishedPages[0]?.path ?? null
}

export async function getReleaseListData(
  adapter: Pick<
    OberonAdapter,
    "can" | "listReleases" | "listPages" | "listComponents" | "getComponent" | "getRevision"
  >,
): Promise<ReleaseListContextData> {
  const [releases, pages, publishedPageKeys, sharedComponents, canWriteReleases] =
    await Promise.all([
      adapter.listReleases(),
      adapter.listPages(),
      getPublishedPageKeys(adapter),
      listSharedComponents(adapter),
      adapter.can({ action: "releases", permission: "write" }),
    ])

  return {
    releases: releases.map((release) => ({
      ...release,
      canPreview:
        canWriteReleases &&
        release.status === "open" &&
        resolveReleasePreviewPath(release, pages, publishedPageKeys) !== null,
    })),
    pages,
    sharedComponents,
  }
}

async function resolveOverlaidComponentData(
  adapter: Pick<OberonAdapter, "getRevision" | "getPublishedComponent">,
  component: { key: string; publishedRevisionId: string | null; publishedData?: PageData | null },
  entry?: OberonReleaseEntry,
): Promise<{ data: PageData; revisionId: string } | null> {
  if (entry?.publication?.action === "unpublish") {
    return null
  }
  if (entry?.publication?.action === "publish") {
    const rev = await adapter.getRevision({
      componentKey: component.key,
      revisionId: entry.publication.revisionId,
    })
    return rev ? { data: rev.data, revisionId: rev.revisionId } : null
  }
  if (!component.publishedRevisionId) {
    return null
  }
  if (component.publishedData) {
    return { data: component.publishedData, revisionId: component.publishedRevisionId }
  }
  const published = await adapter.getPublishedComponent({ key: component.key })
  return published
    ? { data: published.publishedData, revisionId: published.publishedRevisionId }
    : null
}

export async function getActivePreviewRelease(
  adapter: Pick<OberonAdapter, "getPreview" | "can" | "getRelease">,
): Promise<OberonRelease | null> {
  const releaseId = await adapter.getPreview()
  if (!releaseId) return null

  if (!(await adapter.can({ action: "releases", permission: "write" }))) {
    return null
  }

  return adapter.getRelease({ id: releaseId })
}

export async function resolveReleasePreviewPage(
  adapter: Pick<
    OberonAdapter,
    "listPages" | "getComponent" | "getRevision" | "getPublishedComponent"
  >,
  release: OberonRelease,
  path: string,
): Promise<{ path: string; data: PageData } | null> {
  const allPages = await adapter.listPages()
  const targetPage = allPages.find(
    (page) => (release.entries[page.componentKey]?.path ?? page.path) === path,
  )
  if (!targetPage) return null

  const component = await adapter.getComponent({ key: targetPage.componentKey })
  if (component?.type !== "page") return null

  const resolved = await resolveOverlaidComponentData(
    adapter,
    component,
    release.entries[component.key],
  )
  if (!resolved) return null

  return { path, data: resolved.data }
}

export async function getReleasePreviewSharedComponents(
  adapter: Pick<OberonAdapter, "listComponents" | "getRevision" | "getPublishedComponent">,
  release: OberonRelease,
): Promise<SharedComponentLibrary> {
  const sharedComponents: SharedComponentLibrary = {}
  const sharedList = await adapter.listComponents("shared")
  await Promise.all(
    sharedList.map(async (shared) => {
      const resolved = await resolveOverlaidComponentData(
        adapter,
        shared,
        release.entries[shared.key],
      )
      if (resolved) sharedComponents[shared.key] = resolved.data
    }),
  )
  return sharedComponents
}

export function createReleasePreviewHandler(
  adapter: Pick<
    OberonAdapter,
    "can" | "getRelease" | "setPreview" | "listPages" | "listComponents"
  >,
): OberonHandler {
  return {
    GET: async (request) => {
      const url = new URL(request.url)

      if (url.searchParams.get("exit") === "1") {
        await adapter.setPreview(null)
        return new Response(null, {
          status: 307,
          headers: {
            Location: "/cms/releases",
            "Cache-Control": "private, no-store",
            "Set-Cookie": buildReleasePreviewCookie(null),
          },
        })
      }

      if (!(await adapter.can({ action: "releases", permission: "write" }))) {
        return new Response("Forbidden", { status: 403 })
      }

      const releaseId = url.searchParams.get("release")
      if (!releaseId) {
        return new Response("Missing release id", { status: 400 })
      }

      const release = await adapter.getRelease({ id: releaseId })
      if (!release || release.status !== "open") {
        return new Response("Release not found", { status: 404 })
      }

      const [pages, publishedPageKeys] = await Promise.all([
        adapter.listPages(),
        getPublishedPageKeys(adapter),
      ])
      const targetPath = resolveReleasePreviewPath(release, pages, publishedPageKeys)
      if (!targetPath) {
        return new Response("No Page to preview", {
          status: 404,
          headers: { "Cache-Control": "private, no-store" },
        })
      }
      await adapter.setPreview(release.id)

      return new Response(null, {
        status: 307,
        headers: {
          Location: targetPath,
          "Cache-Control": "private, no-store",
          "Set-Cookie": buildReleasePreviewCookie(release.id),
        },
      })
    },
  }
}
