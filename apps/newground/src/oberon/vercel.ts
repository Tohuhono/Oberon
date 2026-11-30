import { componentTag, type OberonPlugin } from "@oberoncms/core"
import { createMiddleware } from "@tanstack/react-start"
import { appendResponseHeader, setResponseHeader } from "@tanstack/react-start/server"
import { addCacheTag, invalidateByTag } from "@vercel/functions"

const sharedTag = "oberon-components-shared"

async function refreshComponent(key: string, shared: boolean) {
  try {
    await invalidateByTag(await componentTag(key))
    if (shared) await invalidateByTag(sharedTag)
  } catch (error) {
    console.error("Failed to invalidate Component cache", error)
  }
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
          getComponent:
            ({ next }) =>
            async ({ key }) => {
              const component = await next({ key })
              if (component?.type !== "shared") await addCacheTag(await componentTag(key))
              return component
            },
          listComponents:
            ({ next }) =>
            async (type) => {
              if (type === "shared") await addCacheTag(sharedTag)
              return next(type)
            },
          addComponent:
            ({ next }) =>
            async (component) => {
              await next(component)
              await refreshComponent(component.key, component.type === "shared")
            },
          updateComponent:
            ({ next }) =>
            async (component) => {
              await next(component)
              await refreshComponent(component.key, component.type === "shared")
            },
          deleteComponent:
            ({ next }) =>
            async ({ key }) => {
              await next({ key })
              await refreshComponent(key, true)
            },
        }
      : {},
})
