import { componentTag, pathTag, type ComponentType, type OberonPlugin } from "@oberoncms/core"
import { createMiddleware } from "@tanstack/react-start"
import { appendResponseHeader, setResponseHeader } from "@tanstack/react-start/server"
import { addCacheTag, invalidateByTag } from "@vercel/functions"

const componentListTag = (type?: ComponentType) =>
  type ? `oberon-components-${type}` : "oberon-components"

async function invalidateTagSafely(tag: string) {
  try {
    await invalidateByTag(tag)
  } catch (error) {
    console.error("Failed to invalidate cache tag", error)
  }
}

async function invalidateComponentListTags(type?: ComponentType) {
  if (type) {
    await invalidateTagSafely(componentListTag(type))
  } else {
    await invalidateTagSafely(componentListTag("page"))
    await invalidateTagSafely(componentListTag("shared"))
  }
  await invalidateTagSafely(componentListTag())
}

export const applyCDNHeaders = createMiddleware().server(async ({ request, next }) => {
  const cacheable =
    request.method === "GET" &&
    !["cookie", "authorization", "proxy-authorization", "range"].some((header) =>
      request.headers.has(header),
    )

  setResponseHeader(
    "Vercel-CDN-Cache-Control",
    cacheable ? "public, max-age=31536000" : "private, no-store",
  )
  appendResponseHeader("Vary", "Accept, X-TSR-ServerFn")
  return next()
})

export const plugin: OberonPlugin = ({ phase }) => ({
  name: "@oberon/newground/vercel",
  adapter:
    phase === "runtime"
      ? {
          getPageByPath:
            ({ next }) =>
            async ({ path }) => {
              await addCacheTag(await pathTag(path))
              return next({ path })
            },
          getPublishedComponent:
            ({ next }) =>
            async ({ key }) => {
              await addCacheTag(await componentTag(key))
              return next({ key })
            },
          listComponents:
            ({ next }) =>
            async (type) => {
              await addCacheTag(componentListTag(type))
              return next(type)
            },
          createComponent:
            ({ next }) =>
            async (input) => {
              const created = await next(input)
              if (input.type === "page" && input.path) {
                await invalidateTagSafely(await pathTag(input.path))
              }
              if (created.publishedData) {
                await invalidateTagSafely(await componentTag(created.key))
                await invalidateComponentListTags(created.type)
              }
              return created
            },
          publishComponent:
            ({ next }) =>
            async (input) => {
              const published = await next(input)
              await invalidateTagSafely(await componentTag(published.key))
              await invalidateComponentListTags(published.type)
              return published
            },
          unpublishComponent:
            ({ getAdapter, next }) =>
            async (input) => {
              const component = await getAdapter().getComponent({ key: input.key })
              await next(input)
              await invalidateTagSafely(await componentTag(input.key))
              await invalidateComponentListTags(component?.type)
            },
          deleteComponent:
            ({ getAdapter, next }) =>
            async ({ key }) => {
              const component = await getAdapter().getComponent({ key })
              const pages = component?.type === "page" ? await getAdapter().listPages() : []
              const page = pages.find((p) => p.componentKey === key)
              await next({ key })
              await invalidateTagSafely(await componentTag(key))
              await invalidateComponentListTags(component?.type)
              if (page) {
                await invalidateTagSafely(await pathTag(page.path))
              }
            },
          renamePage:
            ({ next }) =>
            async ({ oldPath, newPath }) => {
              const renamed = await next({ oldPath, newPath })
              await invalidateTagSafely(await pathTag(oldPath))
              await invalidateTagSafely(await pathTag(newPath))
              return renamed
            },
          publishRelease:
            ({ next }) =>
            async (input) => {
              const result = await next(input)
              for (const component of [
                ...result.publishedComponents,
                ...result.unpublishedComponents,
              ]) {
                await invalidateTagSafely(await componentTag(component.key))
              }
              for (const renamed of result.renamedPages) {
                await invalidateTagSafely(await pathTag(renamed.oldPath))
                await invalidateTagSafely(await pathTag(renamed.newPath))
              }
              await invalidateComponentListTags()
              return result
            },
        }
      : {},
})
