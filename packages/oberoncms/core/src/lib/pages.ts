import type { OberonAdapter } from "./dtd"

export async function getPublishedPageKeys(adapter: Pick<OberonAdapter, "listComponents">) {
  const components = await adapter.listComponents("page")
  return new Set(
    components
      .filter((component) => component.publishedRevisionId !== null)
      .map((component) => component.key),
  )
}
