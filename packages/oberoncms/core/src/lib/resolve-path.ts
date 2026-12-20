import { ResolvePathSchema, type OberonAdapter } from "./dtd"
import { getActivePreviewRelease, resolveReleasePreviewPage } from "./releases"
import { resolveSlug } from "./utils"

export async function resolvePath(adapter: OberonAdapter, rawPath: string | string[] = []) {
  const { path } = ResolvePathSchema.parse({
    path: Array.isArray(rawPath) ? resolveSlug(rawPath) : rawPath,
  })
  await adapter.will({ action: "pages", permission: "read" })
  const previewRelease = await getActivePreviewRelease(adapter)
  if (previewRelease) {
    const overlaid = await resolveReleasePreviewPage(adapter, previewRelease, path)
    if (!overlaid) return adapter.notFound()
    return overlaid
  }

  const page = await adapter.getPageByPath({ path })
  if (!page) return adapter.notFound()

  const component = await adapter.getPublishedComponent({ key: page.componentKey })
  if (component?.type !== "page") return adapter.notFound()

  return { path: page.path, data: component.publishedData }
}
