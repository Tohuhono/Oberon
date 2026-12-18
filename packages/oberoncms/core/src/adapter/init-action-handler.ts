import {
  INITIAL_DATA,
  ResponseError,
  type OberonAdapter,
  type OberonResponse,
  type OberonServerActions,
} from "../lib/dtd"
import { getActivePreviewRelease, resolveReleasePreviewPage } from "../lib/releases"
import { createTimeOrderedId } from "../lib/utils"

export async function transport<T>(
  action: () => Promise<T>,
  options: { successMessage?: string | ((result: T) => string | undefined) } = {},
): OberonResponse<T> {
  try {
    const result = await action()
    const message =
      typeof options.successMessage === "function"
        ? options.successMessage(result)
        : options.successMessage

    return {
      status: "success",
      message,
      result,
    }
  } catch (error) {
    if (error instanceof ResponseError) {
      return {
        status: "error",
        message: error.message,
      }
    }
    console.error(error)
    return {
      status: "error",
      message: "An unexpected error occured",
    }
  }
}

export async function listPages(adapter: OberonAdapter) {
  await adapter.will({ action: "site", permission: "read" })
  await adapter.will({ action: "components", permission: "read" })
  return adapter.listPages()
}

export async function addComponent(
  adapter: OberonAdapter,
  component: Parameters<OberonServerActions["addComponent"]>[0],
) {
  const user = await adapter.whoWill({ action: "components", permission: "write" })
  const now = new Date()
  const revisionId = createTimeOrderedId()
  if (component.type === "page") {
    return adapter.createComponent({
      key: crypto.randomUUID(),
      type: "page",
      path: component.path,
      revisionId,
      data: component.data ?? INITIAL_DATA,
      publish: false,
      createdAt: now,
      createdBy: user.email,
    })
  }
  return adapter.createComponent({
    key: component.key,
    type: "shared",
    revisionId,
    data: component.data,
    publish: false,
    createdAt: now,
    createdBy: user.email,
  })
}

export function createActionHandler(adapter: OberonAdapter): OberonServerActions {
  return {
    resolvePath: async ({ path }) => {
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
    },
    addComponent: (component) => transport(() => addComponent(adapter, component)),
    addImage: (data) =>
      transport(async () => {
        await adapter.will({ action: "images", permission: "write" })
        await adapter.addImage(data)
        return adapter.getAllImages()
      }),
    addUser: (data) =>
      transport(async () => {
        await adapter.will({ action: "users", permission: "write" })
        const { email, role } = data
        const { id } = await adapter.addUser({ email, role })
        return { id, email, role }
      }),
    deleteComponent: (data) =>
      transport(async () => {
        await adapter.will({ action: "components", permission: "write" })
        await adapter.deleteComponent(data)
      }),
    deleteImage: (data) =>
      transport(async () => {
        await adapter.will({ action: "images", permission: "write" })
        await adapter.deleteImage(data)
      }),
    deleteUser: (data) =>
      transport(async () => {
        await adapter.will({ action: "users", permission: "write" })
        const { id } = data
        await adapter.deleteUser(data)
        return { id }
      }),
    can: (data) => transport(() => adapter.can(data)),
    changeRole: (data) =>
      transport(async () => {
        await adapter.will({ action: "users", permission: "write" })
        const { role, id } = data
        await adapter.changeRole({ role, id })
        return { role, id }
      }),
    getAllImages: () =>
      transport(async () => {
        await adapter.will({ action: "images", permission: "read" })
        return adapter.getAllImages()
      }),
    listComponents: (data) =>
      transport(async () => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.listComponents(data.type)
      }),
    getAllPaths: () =>
      transport(async () => {
        await adapter.will({ action: "pages", permission: "read" })
        return adapter.getAllPaths()
      }),
    getAllUsers: () =>
      transport(async () => {
        await adapter.will({ action: "users", permission: "read" })
        return adapter.getAllUsers()
      }),
    getConfig: () =>
      transport(async () => {
        await adapter.will({ action: "site", permission: "read" })
        return adapter.getConfig()
      }),
    getComponent: (data) =>
      transport(async () => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.getComponent(data)
      }),
    getRevision: (data) =>
      transport(async () => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.getRevision(data)
      }),
    listRevisions: (data) =>
      transport(async () => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.listRevisions(data)
      }),
    saveRevision: (data) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "components", permission: "write" })
          return adapter.saveRevision({
            componentKey: data.componentKey,
            revisionId: createTimeOrderedId(),
            data: data.data,
            createdAt: new Date(),
            createdBy: user.email,
          })
        },
        { successMessage: "Saved revision" },
      ),
    restoreRevision: ({ componentKey, revisionId }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "components", permission: "write" })
          return adapter.restoreRevision({
            componentKey,
            revisionId,
            createdBy: user.email,
          })
        },
        { successMessage: "Restored revision as new unpublished Revision" },
      ),
    renamePage: (data) =>
      transport(
        async () => {
          await adapter.will({ action: "pages", permission: "write" })
          return adapter.renamePage(data)
        },
        { successMessage: ({ path }) => `Renamed page to ${path}` },
      ),
    migrateData: () =>
      transport(async () => {
        const user = await adapter.whoWill({ action: "site", permission: "write" })
        return adapter.migrateData(user)
      }),
    publishComponent: ({ key, revisionId, data }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "components", permission: "write" })
          const now = new Date()
          let targetRevisionId = revisionId

          if (data) {
            const saved = await adapter.saveRevision({
              componentKey: key,
              revisionId: createTimeOrderedId(),
              data,
              createdAt: now,
              createdBy: user.email,
            })
            targetRevisionId = saved.revisionId
          } else if (!targetRevisionId) {
            const existing = await adapter.getComponent({ key })
            if (!existing) {
              throw new ResponseError(`Component not found: ${key}`)
            }
            targetRevisionId = existing.latestRevisionId
          }

          await adapter.publishComponent({
            key,
            revisionId: targetRevisionId,
            publishedAt: now,
            publishedBy: user.email,
          })

          const pages = await adapter.listPages()
          const page = pages.find((p) => p.componentKey === key)

          return { key: page?.path ?? key, revisionId: targetRevisionId }
        },
        { successMessage: ({ key: publishedKey }) => `Successfully published ${publishedKey}` },
      ),
    unpublishComponent: ({ key }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "components", permission: "write" })
          await adapter.unpublishComponent({
            key,
            updatedAt: new Date(),
            updatedBy: user.email,
          })
        },
        { successMessage: "Unpublished component" },
      ),
    createRelease: ({ title }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "releases", permission: "write" })
          const now = new Date()
          return adapter.createRelease({
            id: createTimeOrderedId(),
            title,
            status: "open",
            previewSecret: null,
            entries: {},
            createdAt: now,
            createdBy: user.email,
            updatedAt: now,
            updatedBy: user.email,
            publishedAt: null,
            publishedBy: null,
          })
        },
        { successMessage: ({ title: releaseTitle }) => `Created release ${releaseTitle}` },
      ),
    getRelease: (data) =>
      transport(async () => {
        await adapter.will({ action: "releases", permission: "read" })
        return adapter.getRelease(data)
      }),
    listReleases: () =>
      transport(async () => {
        await adapter.will({ action: "releases", permission: "read" })
        return adapter.listReleases()
      }),
    updateRelease: ({ id, title, entries }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "releases", permission: "write" })
          return adapter.updateRelease({
            id,
            title,
            entries,
            updatedAt: new Date(),
            updatedBy: user.email,
          })
        },
        { successMessage: "Updated release" },
      ),
    deleteRelease: (data) =>
      transport(
        async () => {
          await adapter.will({ action: "releases", permission: "write" })
          await adapter.deleteRelease(data)
        },
        { successMessage: "Deleted release" },
      ),
    publishRelease: ({ id }) =>
      transport(
        async () => {
          const user = await adapter.whoWill({ action: "releases", permission: "write" })
          return adapter.publishRelease({
            id,
            publishedAt: new Date(),
            publishedBy: user.email,
          })
        },
        { successMessage: ({ release }) => `Successfully published release ${release.title}` },
      ),
    signIn: (data) => transport(() => adapter.signIn(data)),
    signOut: () => transport(() => adapter.signOut()),
  }
}
