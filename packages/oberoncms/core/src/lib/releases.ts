import type {
  OberonAdapter,
  OberonHandler,
  OberonRelease,
  OberonReleaseEntry,
  PageData,
  SharedComponentLibrary,
} from "./dtd"
import { PagePathSchema } from "./dtd"
import { getPublishedPageKeys } from "./pages"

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

export async function getReleasePages(
  adapter: Pick<OberonAdapter, "listPages" | "listComponents">,
) {
  const [pages, publishedKeys] = await Promise.all([
    adapter.listPages(),
    getPublishedPageKeys(adapter),
  ])
  const paths = new Map(pages.map((page) => [page.componentKey, page.path]))

  function previewPath(release: OberonRelease) {
    for (const [key, entry] of Object.entries(release.entries)) {
      const path = paths.get(key)
      if (!path || entry.publication?.action === "unpublish") continue
      if (entry.publication?.action === "publish" || publishedKeys.has(key)) {
        return entry.path ?? path
      }
    }

    return pages.find(
      ({ componentKey }) =>
        publishedKeys.has(componentKey) &&
        release.entries[componentKey]?.publication?.action !== "unpublish",
    )?.path
  }

  return { pages, previewPath }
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
      if (!release) {
        return new Response("Release not found", { status: 404 })
      }

      const { previewPath } = await getReleasePages(adapter)
      const targetPath = PagePathSchema.safeParse(previewPath(release))
      if (!targetPath.success)
        return new Response("No Page to preview", {
          status: 404,
          headers: { "Cache-Control": "private, no-store" },
        })
      await adapter.setPreview(release.id)

      return new Response(null, {
        status: 307,
        headers: {
          Location: targetPath.data,
          "Cache-Control": "private, no-store",
          "Set-Cookie": buildReleasePreviewCookie(release.id),
        },
      })
    },
  }
}
