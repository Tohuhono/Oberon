import type {
  OberonAdapter,
  OberonClientContext,
  OberonEditorComponent,
  OberonPageMeta,
  OberonRelease,
  OberonReleaseEntry,
  OberonSharedComponentRecord,
  PageData,
  SharedComponentLibrary,
} from "./dtd"
import { getSharedComponentTitle } from "./shared-components"
import { previewUrl } from "./utils"

export function getReleaseComponentLabel(
  componentKey: string,
  pagesByKey: Map<string, OberonPageMeta>,
  sharedByKey: Map<string, OberonSharedComponentRecord>,
) {
  const page = pagesByKey.get(componentKey)
  if (page) return `${page.path} (Page)`
  const shared = sharedByKey.get(componentKey)
  if (shared) return `${getSharedComponentTitle(shared.data, shared.key)} (Shared)`
  return `${componentKey} (Deleted)`
}

export function getReleasePreviewHref(
  release: OberonRelease,
  pagesByKey: Map<string, OberonPageMeta>,
) {
  for (const [componentKey, entry] of Object.entries(release.entries)) {
    const page = pagesByKey.get(componentKey)
    if (!page) continue
    if (entry.publication?.action === "unpublish") continue
    const targetPath = entry.path ?? page.path
    return previewUrl({ path: targetPath, releaseId: release.id })
  }
  return previewUrl({ releaseId: release.id })
}

export function hasIndependentPublishConflict(
  release: OberonRelease,
  componentKey: string,
  entry: OberonReleaseEntry,
  pagesByKey: Map<string, OberonPageMeta>,
  sharedByKey: Map<string, OberonSharedComponentRecord>,
) {
  const component = pagesByKey.get(componentKey) ?? sharedByKey.get(componentKey)
  if (!component?.publishedAt) return false
  if (component.publishedAt > release.updatedAt) {
    if (
      entry.publication?.action === "publish" &&
      component.publishedRevisionId === entry.publication.revisionId
    ) {
      return false
    }
    return true
  }
  return false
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

export async function getReleasePreviewContext(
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

  const resolvedTarget = await resolveOverlaidComponentData(
    adapter,
    targetComponent,
    release.entries[targetComponent.key],
  )
  if (!resolvedTarget) {
    return adapter.notFound()
  }

  const sharedComponents: SharedComponentLibrary = {}
  const sharedList = allComponents.filter((component) => component.type === "shared")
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

  const editorComponent: OberonEditorComponent = {
    ...targetComponent,
    data: resolvedTarget.data,
    revisionId: resolvedTarget.revisionId,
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
