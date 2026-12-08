import type { OberonAdapter } from "./dtd"
import { getTitle, parseClientAction, resolveSlug } from "./utils"

export async function getMetaData(
  { getPageByPath, getPublishedComponent }: OberonAdapter,
  path: string[] = [],
  action?: string,
) {
  const slug = resolveSlug(path)

  if (action) {
    const clientAction = parseClientAction(action)

    return {
      title: clientAction ? getTitle(clientAction, slug) : "Oberon CMS",
    }
  }

  const page = await getPageByPath({ path: slug })
  const component = page ? await getPublishedComponent({ key: page.componentKey }) : null

  return {
    title:
      component?.publishedData.root.props?.title ||
      component?.publishedData.root.title ||
      "Oberon CMS",
  }
}
