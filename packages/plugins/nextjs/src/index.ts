import {
  componentTag,
  pathTag,
  type ComponentType,
  type OberonAdapter,
  type OberonPlugin,
} from "@oberoncms/core"
import { nextCookies } from "better-auth/next-js"
import { revalidatePath, revalidateTag, updateTag, unstable_cache as cache } from "next/cache"
import { draftMode, headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { connection } from "next/server"

import { name, version } from "../package.json" with { type: "json" }
import { NextRenderProvider } from "./render-provider.client"

export { createRestHandler } from "./handler"

const componentListTag = (type?: ComponentType) =>
  type ? `oberon-components-${type}` : "oberon-components"

async function findPagePath(adapter: Pick<OberonAdapter, "listPages">, componentKey: string) {
  const pages = await adapter.listPages()
  return pages.find((page) => page.componentKey === componentKey)?.path
}

function expireTag(tag: string) {
  return revalidateTag(tag, { expire: 0 })
}

function refreshComponentLists(type?: ComponentType, invalidate = updateTag) {
  if (type) {
    invalidate(componentListTag(type))
  } else {
    invalidate(componentListTag("page"))
    invalidate(componentListTag("shared"))
  }
  invalidate(componentListTag())
  revalidatePath("/cms/pages")
  revalidatePath("/cms/library")
  revalidatePath("/cms/releases")
}

export const plugin: OberonPlugin = ({ phase }) => {
  return {
    name,
    version,
    renderProvider: phase === "runtime" ? NextRenderProvider : undefined,
    adapter:
      phase === "runtime"
        ? {
            redirect:
              () =>
              ({ href }) =>
                redirect(href),
            notFound: () => notFound,
            getRequestHeaders: () => async () => {
              await connection()
              return headers()
            },
            getPreview:
              ({ next }) =>
              async () => {
                try {
                  if (!(await draftMode()).isEnabled) return null
                } catch {
                  return null
                }
                return next()
              },
            setPreview:
              ({ next }) =>
              async (releaseId) => {
                const mode = await draftMode()
                if (releaseId) {
                  mode.enable()
                } else {
                  mode.disable()
                }
                return next(releaseId)
              },
            getAuthPlugins:
              ({ next }) =>
              () => [...next(), nextCookies()],
            createComponent:
              ({ next }) =>
              async (input) => {
                const created = await next(input)
                refreshComponentLists(created.type, expireTag)
                if (input.type === "page" && input.path) {
                  expireTag("oberon-pages")
                  expireTag(await pathTag(input.path))
                  if (created.publishedData) {
                    expireTag(await componentTag(created.key))
                    revalidatePath(input.path)
                  }
                } else if (created.publishedData) {
                  expireTag(await componentTag(created.key))
                }
                return created
              },
            saveRevision:
              ({ next }) =>
              async (input) => {
                const saved = await next(input)
                refreshComponentLists()
                return saved
              },
            publishComponent:
              ({ getAdapter, next }) =>
              async (input) => {
                const published = await next(input)
                updateTag(await componentTag(published.key))
                refreshComponentLists(published.type)
                if (published.type === "page") {
                  const path = await findPagePath(getAdapter(), published.key)
                  if (path) revalidatePath(path)
                }
                return published
              },
            unpublishComponent:
              ({ getAdapter, next }) =>
              async (input) => {
                const component = await getAdapter().getComponent({ key: input.key })
                const path =
                  component?.type === "page"
                    ? await findPagePath(getAdapter(), input.key)
                    : undefined
                await next(input)
                updateTag(await componentTag(input.key))
                refreshComponentLists(component?.type)
                if (path) revalidatePath(path)
              },
            deleteComponent:
              ({ getAdapter, next }) =>
              async ({ key }) => {
                const component = await getAdapter().getComponent({ key })
                const path =
                  component?.type === "page" ? await findPagePath(getAdapter(), key) : undefined
                await next({ key })
                updateTag(await componentTag(key))
                refreshComponentLists(component?.type)
                if (path) {
                  updateTag("oberon-pages")
                  updateTag(await pathTag(path))
                  revalidatePath(path)
                }
              },
            renamePage:
              ({ next }) =>
              async ({ oldPath, newPath }) => {
                const renamed = await next({ oldPath, newPath })
                updateTag(await pathTag(oldPath))
                updateTag(await pathTag(newPath))
                updateTag("oberon-pages")
                revalidatePath(oldPath)
                revalidatePath(newPath)
                revalidatePath("/cms/pages")
                revalidatePath("/cms/releases")
                return renamed
              },
            createRelease:
              ({ next }) =>
              async (release) => {
                const created = await next(release)
                revalidatePath("/cms/releases")
                return created
              },
            updateRelease:
              ({ next }) =>
              async (input) => {
                const updated = await next(input)
                revalidatePath("/cms/releases")
                return updated
              },
            deleteRelease:
              ({ next }) =>
              async (input) => {
                await next(input)
                revalidatePath("/cms/releases")
              },
            publishRelease:
              ({ getAdapter, next }) =>
              async (input) => {
                const result = await next(input)
                for (const component of [
                  ...result.publishedComponents,
                  ...result.unpublishedComponents,
                ]) {
                  updateTag(await componentTag(component.key))
                }
                for (const renamed of result.renamedPages) {
                  updateTag(await pathTag(renamed.oldPath))
                  updateTag(await pathTag(renamed.newPath))
                  revalidatePath(renamed.oldPath)
                  revalidatePath(renamed.newPath)
                }
                updateTag("oberon-pages")
                refreshComponentLists()

                const allPages = await getAdapter().listPages()
                const affectedPageKeys = new Set(
                  [...result.publishedComponents, ...result.unpublishedComponents]
                    .filter((c) => c.type === "page")
                    .map((c) => c.key),
                )
                for (const page of allPages) {
                  if (affectedPageKeys.has(page.componentKey)) {
                    revalidatePath(page.path)
                  }
                }
                return result
              },
            updateSite:
              ({ next }) =>
              async (site) => {
                await next(site)
                updateTag("oberon-config")
              },
            addImage:
              ({ next }) =>
              async (image) => {
                await next(image)
                updateTag("oberon-images")
              },
            deleteImage:
              ({ next }) =>
              async (data) => {
                await next(data)
                updateTag("oberon-images")
              },
            addUser:
              ({ next }) =>
              async (user) => {
                const createdUser = await next(user)
                updateTag("oberon-users")
                return createdUser
              },
            deleteUser:
              ({ next }) =>
              async (data) => {
                await next(data)
                updateTag("oberon-users")
              },
            changeRole:
              ({ next }) =>
              async (data) => {
                await next(data)
                updateTag("oberon-users")
              },
            getPageByPath:
              ({ next }) =>
              async ({ path }) =>
                cache(next, ["oberon-get-page-by-path"], { tags: [await pathTag(path)] })({
                  path,
                }),
            listPages: ({ next }) =>
              cache(next, ["oberon-list-pages"], {
                tags: ["oberon-pages"],
              }),
            getPublishedComponent:
              ({ next }) =>
              async ({ key }) =>
                cache(next, ["oberon-get-published-component"], {
                  tags: [await componentTag(key)],
                })({ key }),
            listComponents:
              ({ next }) =>
              (type) =>
                cache(next, ["oberon-list-components"], { tags: [componentListTag(type)] })(type),
            getAllUsers: ({ next }) =>
              cache(next, ["oberon-get-all-users"], {
                tags: ["oberon-users"],
              }),
            getAllImages: ({ next }) =>
              cache(next, ["oberon-get-all-images"], {
                tags: ["oberon-images"],
              }),
            getSite: ({ next }) =>
              cache(next, ["oberon-get-site"], {
                tags: ["oberon-config"],
              }),
          }
        : {},
  }
}
