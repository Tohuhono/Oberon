import type {
  OberonAdapter,
  OberonHandler,
  OberonPageMeta,
  OberonRelease,
  OberonReleaseEntry,
  OberonSharedComponentRecord,
  PageData,
  SharedComponentLibrary,
} from "./dtd"
import { getSharedComponentTitle } from "./shared-components"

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

function sanitizePreviewRedirectPath(path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return "/"
  }
  return path
}

export function getReleaseComponentLabel(
  componentKey: string,
  pagesByKey: Map<string, OberonPageMeta>,
  sharedByKey: Map<string, OberonSharedComponentRecord>,
) {
  const page = pagesByKey.get(componentKey)
  if (page) return `${page.path} (Page)`
  const shared = sharedByKey.get(componentKey)
  if (shared) return `${getSharedComponentTitle(shared.data, shared.key)} (Custom component)`
  return `${componentKey} (Deleted)`
}

function isPagePublishedInRelease(page: OberonPageMeta, entry?: OberonReleaseEntry) {
  if (entry?.publication?.action === "publish") return true
  if (entry?.publication?.action === "unpublish") return false
  return page.publishedRevisionId !== null
}

export function getReleasePreviewHref(
  release: OberonRelease,
  pagesByKey: Map<string, OberonPageMeta>,
): string | null {
  let targetPath: string | null = null

  for (const [componentKey, entry] of Object.entries(release.entries)) {
    const page = pagesByKey.get(componentKey)
    if (!page || !isPagePublishedInRelease(page, entry)) continue
    targetPath = entry.path ?? page.path
    break
  }

  if (!targetPath) {
    const publishedPaths = Array.from(pagesByKey.values())
      .filter((page) => isPagePublishedInRelease(page, release.entries[page.key]))
      .map((page) => release.entries[page.key]?.path ?? page.path)
      .sort((a, b) => a.localeCompare(b))

    targetPath = publishedPaths.includes("/") ? "/" : (publishedPaths[0] ?? null)
  }

  if (!targetPath) return null

  const params = new URLSearchParams({
    release: release.id,
    to: targetPath,
  })
  return `/cms/api/release-preview?${params.toString()}`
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
  adapter: Pick<OberonAdapter, "can" | "getRelease" | "setPreview">,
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
      if (!release) {
        return new Response("Release not found", { status: 404 })
      }

      const targetPath = sanitizePreviewRedirectPath(url.searchParams.get("to"))
      await adapter.setPreview(release.id)

      return new Response(null, {
        status: 307,
        headers: {
          Location: targetPath,
          "Set-Cookie": buildReleasePreviewCookie(release.id),
        },
      })
    },
  }
}
