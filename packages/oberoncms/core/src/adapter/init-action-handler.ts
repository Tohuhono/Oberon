import { iterateStreamResponse } from "@tohuhono/utils"
import { z } from "zod"

import * as model from "../lib/dtd"
import { INITIAL_DATA, ResponseError, type OberonAdapter } from "../lib/dtd"
import { getActivePreviewRelease, resolveReleasePreviewPage } from "../lib/releases"
import {
  getSharedComponentLibrary,
  listSharedComponents,
  isSharedComponentKey,
} from "../lib/shared-components"
import { createTimeOrderedId } from "../lib/utils"

async function addComponent(
  adapter: OberonAdapter,
  component: z.infer<typeof model.AddComponentSchema>,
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

async function resolveTargetComponent(
  adapter: Pick<OberonAdapter, "getPageByPath" | "getComponent">,
  slug: string,
) {
  if (isSharedComponentKey(slug)) {
    const component = await adapter.getComponent({ key: slug })
    return component ? { component, path: undefined } : null
  }

  const page = await adapter.getPageByPath({ path: slug })
  if (!page) return null
  const component = await adapter.getComponent({ key: page.componentKey })
  return component ? { component, path: page.path } : null
}

export const CopyPageSchema = model.AddPageSchema.extend({ componentKey: model.ComponentKeySchema })
export const DocumentSchema = z.object({
  slug: z.string(),
  revisionId: model.RevisionIdSchema.optional(),
})
export function createActionHandler(adapter: OberonAdapter) {
  return {
    resolvePath: async ({ path }: z.infer<typeof model.ResolvePathSchema>) => {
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
    addComponent: (input: z.infer<typeof model.AddComponentSchema>) => addComponent(adapter, input),
    listPages: async () => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.listPages()
    },
    copyPage: async ({ componentKey, path }: z.infer<typeof CopyPageSchema>) => {
      await adapter.will({ action: "components", permission: "read" })
      const source = await adapter.getComponent({ key: componentKey })
      const revision =
        source?.type === "page" &&
        (await adapter.getRevision({ componentKey, revisionId: source.latestRevisionId }))
      if (!revision)
        throw new ResponseError("Could not copy the Page. The source Page or Revision is missing.")
      await addComponent(adapter, { type: "page", path, data: revision.data })
    },
    library: async () => {
      await adapter.will({ action: "components", permission: "read" })
      return listSharedComponents(adapter)
    },
    shared: async () => {
      await adapter.will({ action: "components", permission: "write" })
      return getSharedComponentLibrary(adapter)
    },
    document: async ({ slug, revisionId }: z.infer<typeof DocumentSchema>) => {
      await adapter.will({ action: "components", permission: "write" })
      const resolved = await resolveTargetComponent(adapter, slug)
      if (!resolved) return null
      const revision = await adapter.getRevision({
        componentKey: resolved.component.key,
        revisionId: revisionId ?? resolved.component.latestRevisionId,
      })
      if (!revision) return null
      return {
        ...resolved.component,
        path: resolved.path,
        data: revision.data,
        revisionId: revision.revisionId,
      }
    },
    addImage: async (data: z.infer<typeof model.AddImageSchema>) => {
      const user = await adapter.whoWill({ action: "images", permission: "write" })
      const image = { ...data, updatedAt: new Date(), updatedBy: user.email }
      await adapter.addImage(image)
      return image
    },
    addUser: async (data: z.infer<typeof model.AddUserSchema>) => {
      await adapter.will({ action: "users", permission: "write" })
      const { email, role } = data
      const { id } = await adapter.addUser({ email, role })
      return { id, email, role }
    },
    deleteComponent: async (data: z.infer<typeof model.DeleteComponentSchema>) => {
      await adapter.will({ action: "components", permission: "write" })
      await adapter.deleteComponent(data)
    },
    deleteImage: async (data: z.infer<typeof model.DeleteImageSchema>) => {
      await adapter.will({ action: "images", permission: "write" })
      await adapter.deleteImage(data)
    },
    deleteUser: async (data: z.infer<typeof model.DeleteUserSchema>) => {
      await adapter.will({ action: "users", permission: "write" })
      const { id } = data
      await adapter.deleteUser(data)
      return { id }
    },
    can: async (data: z.infer<typeof model.CanSchema>) => adapter.can(data),
    changeRole: async (data: z.infer<typeof model.ChangeRoleSchema>) => {
      await adapter.will({ action: "users", permission: "write" })
      const { role, id } = data
      await adapter.changeRole({ role, id })
      return { role, id }
    },
    getAllImages: async () => {
      await adapter.will({ action: "images", permission: "read" })
      return adapter.getAllImages()
    },
    listComponents: async (data: z.infer<typeof model.ListComponentsSchema>) => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.listComponents(data.type)
    },
    getAllPaths: async () => {
      await adapter.will({ action: "pages", permission: "read" })
      return adapter.getAllPaths()
    },
    getAllUsers: async () => {
      await adapter.will({ action: "users", permission: "read" })
      return adapter.getAllUsers()
    },
    getConfig: async () => {
      await adapter.will({ action: "site", permission: "read" })
      return adapter.getConfig()
    },
    getComponent: async (data: z.infer<typeof model.GetComponentSchema>) => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.getComponent(data)
    },
    getRevision: async (data: z.infer<typeof model.GetRevisionSchema>) => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.getRevision(data)
    },
    listRevisions: async (data: z.infer<typeof model.ListRevisionsSchema>) => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.listRevisions(data)
    },
    saveRevision: async (data: z.infer<typeof model.SaveRevisionSchema>) => {
      const user = await adapter.whoWill({ action: "components", permission: "write" })
      return adapter.saveRevision({
        componentKey: data.componentKey,
        revisionId: createTimeOrderedId(),
        data: data.data,
        createdAt: new Date(),
        createdBy: user.email,
      })
    },
    restoreRevision: async ({
      componentKey,
      revisionId,
    }: z.infer<typeof model.RestoreRevisionSchema>) => {
      const user = await adapter.whoWill({ action: "components", permission: "write" })
      return adapter.restoreRevision({
        componentKey,
        revisionId,
        createdBy: user.email,
      })
    },
    renamePage: async (data: z.infer<typeof model.RenamePageSchema>) => {
      await adapter.will({ action: "pages", permission: "write" })
      return adapter.renamePage(data)
    },
    migrateData: async () => {
      const user = await adapter.whoWill({ action: "site", permission: "write" })
      return iterateStreamResponse(adapter.migrateData(user))
    },
    publishComponent: async ({
      key,
      revisionId,
      data,
    }: z.infer<typeof model.PublishComponentSchema>) => {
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

      return { key, revisionId: targetRevisionId }
    },
    unpublishComponent: async ({ key }: z.infer<typeof model.UnpublishComponentSchema>) => {
      const user = await adapter.whoWill({ action: "components", permission: "write" })
      await adapter.unpublishComponent({
        key,
        updatedAt: new Date(),
        updatedBy: user.email,
      })
    },
    createRelease: async ({ title }: z.infer<typeof model.CreateReleaseSchema>) => {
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
    getRelease: async (data: z.infer<typeof model.GetReleaseSchema>) => {
      await adapter.will({ action: "releases", permission: "read" })
      return adapter.getRelease(data)
    },
    listReleases: async () => {
      await adapter.will({ action: "releases", permission: "read" })
      return adapter.listReleases()
    },
    updateRelease: async ({ id, title, entries }: z.infer<typeof model.UpdateReleaseSchema>) => {
      const user = await adapter.whoWill({ action: "releases", permission: "write" })
      return adapter.updateRelease({
        id,
        title,
        entries,
        updatedAt: new Date(),
        updatedBy: user.email,
      })
    },
    deleteRelease: async (data: z.infer<typeof model.DeleteReleaseSchema>) => {
      await adapter.will({ action: "releases", permission: "write" })
      await adapter.deleteRelease(data)
    },
    publishRelease: async ({ id }: z.infer<typeof model.PublishReleaseSchema>) => {
      const user = await adapter.whoWill({ action: "releases", permission: "write" })
      return adapter.publishRelease({
        id,
        publishedAt: new Date(),
        publishedBy: user.email,
      })
    },
    session: async () => {
      const user = await adapter.whoWill({ action: "site", permission: "read" })
      return { id: user.id, role: user.role }
    },
    signIn: async (data: z.infer<typeof model.SignInSchema>) => adapter.signIn(data),
    signOut: async () => adapter.signOut(),
  }
}
