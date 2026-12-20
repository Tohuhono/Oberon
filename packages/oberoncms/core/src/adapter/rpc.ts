import { createRouterClient, ORPCError, os } from "@orpc/server"
import { RPCHandler } from "@orpc/server/fetch"
import { SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins"
import { iterateStreamResponse } from "@tohuhono/utils"
import { z } from "zod"

import * as model from "../lib/dtd"
import {
  CMS_RPC_PATH,
  INITIAL_DATA,
  PermissionError,
  ResponseError,
  type OberonAdapter,
  type OberonHandler,
} from "../lib/dtd"
import { getActivePreviewRelease, resolveReleasePreviewPage } from "../lib/releases"
import {
  getSharedComponentLibrary,
  isSharedComponentKey,
  listSharedComponents,
} from "../lib/shared-components"
import { createTimeOrderedId } from "../lib/utils"

function rpcError(error: unknown) {
  if (error instanceof PermissionError)
    return new ORPCError("FORBIDDEN", { message: error.message })
  if (error instanceof ResponseError)
    return new ORPCError("BAD_REQUEST", { message: error.message })
  return error
}

async function* migrationResults<T>(results: AsyncIterable<T>) {
  try {
    yield* results
  } catch (error) {
    throw rpcError(error)
  }
}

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

const procedure = os.$context<{ adapter: OberonAdapter }>()

const router = {
  public: {
    resolvePath: procedure
      .input(model.ResolvePathSchema)
      .handler(async ({ context: { adapter }, input: { path } }) => {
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
      }),
    signIn: procedure
      .input(z.object({ email: z.email() }))
      .handler(({ context: { adapter }, input }) => adapter.signIn(input)),
  },
  pages: {
    list: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "components", permission: "read" })
      return adapter.listPages()
    }),
    add: procedure.input(model.AddPageSchema).handler(async ({ context: { adapter }, input }) => {
      await addComponent(adapter, { type: "page", path: input.path })
    }),
    copy: procedure
      .input(model.AddPageSchema.extend({ componentKey: model.ComponentKeySchema }))
      .handler(async ({ context: { adapter }, input: { componentKey, path } }) => {
        await adapter.will({ action: "components", permission: "read" })
        const source = await adapter.getComponent({ key: componentKey })
        const revision =
          source?.type === "page" &&
          (await adapter.getRevision({ componentKey, revisionId: source.latestRevisionId }))
        if (!revision)
          throw new ResponseError(
            "Could not copy the Page. The source Page or Revision is missing.",
          )
        await addComponent(adapter, { type: "page", path, data: revision.data })
      }),
    rename: procedure
      .input(model.RenamePageSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "pages", permission: "write" })
        return adapter.renamePage(input)
      }),
    paths: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "pages", permission: "read" })
      return adapter.getAllPaths()
    }),
  },
  components: {
    add: procedure
      .input(model.AddComponentSchema)
      .handler(({ context: { adapter }, input }) => addComponent(adapter, input)),
    delete: procedure
      .input(model.DeleteComponentSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "components", permission: "write" })
        await adapter.deleteComponent(input)
      }),
    get: procedure
      .input(model.GetComponentSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.getComponent(input)
      }),
    list: procedure
      .input(z.object({ type: model.ComponentTypeSchema }))
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.listComponents(input.type)
      }),
    library: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "components", permission: "read" })
      return listSharedComponents(adapter)
    }),
    shared: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "components", permission: "write" })
      return getSharedComponentLibrary(adapter)
    }),
    document: procedure
      .input(z.object({ slug: z.string(), revisionId: model.RevisionIdSchema.optional() }))
      .handler(async ({ context: { adapter }, input: { slug, revisionId } }) => {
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
      }),
    publish: procedure
      .input(
        z.object({
          key: model.ComponentKeySchema,
          revisionId: model.RevisionIdSchema.optional(),
          data: model.PuckDataSchema.optional(),
        }),
      )
      .handler(async ({ context: { adapter }, input: { key, revisionId, data } }) => {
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
      }),
    unpublish: procedure
      .input(z.object({ key: model.ComponentKeySchema }))
      .handler(async ({ context: { adapter }, input: { key } }) => {
        const user = await adapter.whoWill({ action: "components", permission: "write" })
        await adapter.unpublishComponent({
          key,
          updatedAt: new Date(),
          updatedBy: user.email,
        })
      }),
  },
  revisions: {
    get: procedure
      .input(model.GetRevisionSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.getRevision(input)
      }),
    list: procedure
      .input(model.ListRevisionsSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "components", permission: "read" })
        return adapter.listRevisions(input)
      }),
    save: procedure
      .input(z.object({ componentKey: model.ComponentKeySchema, data: model.PuckDataSchema }))
      .handler(async ({ context: { adapter }, input }) => {
        const user = await adapter.whoWill({ action: "components", permission: "write" })
        return adapter.saveRevision({
          componentKey: input.componentKey,
          revisionId: createTimeOrderedId(),
          data: input.data,
          createdAt: new Date(),
          createdBy: user.email,
        })
      }),
    restore: procedure
      .input(
        z.object({ componentKey: model.ComponentKeySchema, revisionId: model.RevisionIdSchema }),
      )
      .handler(async ({ context: { adapter }, input: { componentKey, revisionId } }) => {
        const user = await adapter.whoWill({ action: "components", permission: "write" })
        return adapter.restoreRevision({
          componentKey,
          revisionId,
          createdBy: user.email,
        })
      }),
  },
  users: {
    list: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "users", permission: "read" })
      return adapter.getAllUsers()
    }),
    add: procedure.input(model.AddUserSchema).handler(async ({ context: { adapter }, input }) => {
      await adapter.will({ action: "users", permission: "write" })
      const { email, role } = input
      const { id } = await adapter.addUser({ email, role })
      return { id, email, role }
    }),
    changeRole: procedure
      .input(model.ChangeRoleSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "users", permission: "write" })
        const { role, id } = input
        await adapter.changeRole({ role, id })
        return { role, id }
      }),
    delete: procedure
      .input(model.DeleteUserSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "users", permission: "write" })
        const { id } = input
        await adapter.deleteUser(input)
        return { id }
      }),
  },
  images: {
    list: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "images", permission: "read" })
      return adapter.getAllImages()
    }),
    add: procedure.input(model.ImageSchema).handler(async ({ context: { adapter }, input }) => {
      const user = await adapter.whoWill({ action: "images", permission: "write" })
      const image = { ...input, updatedAt: new Date(), updatedBy: user.email }
      await adapter.addImage(image)
      return image
    }),
    delete: procedure
      .input(model.DeleteImageSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "images", permission: "write" })
        await adapter.deleteImage(input)
      }),
  },
  releases: {
    list: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "releases", permission: "read" })
      return adapter.listReleases()
    }),
    get: procedure
      .input(model.GetReleaseSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "releases", permission: "read" })
        return adapter.getRelease(input)
      }),
    create: procedure
      .input(model.CreateReleaseSchema)
      .handler(async ({ context: { adapter }, input: { title } }) => {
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
      }),
    update: procedure
      .input(
        z.object({
          id: model.ReleaseIdSchema,
          title: z.string().trim().min(1, "Release title cannot be empty").optional(),
          entries: z.record(model.ComponentKeySchema, model.ReleaseEntrySchema).optional(),
        }),
      )
      .handler(async ({ context: { adapter }, input: { id, title, entries } }) => {
        const user = await adapter.whoWill({ action: "releases", permission: "write" })
        return adapter.updateRelease({
          id,
          title,
          entries,
          updatedAt: new Date(),
          updatedBy: user.email,
        })
      }),
    delete: procedure
      .input(model.DeleteReleaseSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.will({ action: "releases", permission: "write" })
        await adapter.deleteRelease(input)
      }),
    publish: procedure
      .input(model.GetReleaseSchema)
      .handler(async ({ context: { adapter }, input: { id } }) => {
        const user = await adapter.whoWill({ action: "releases", permission: "write" })
        return adapter.publishRelease({
          id,
          publishedAt: new Date(),
          publishedBy: user.email,
        })
      }),
  },
  site: {
    config: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      await adapter.will({ action: "site", permission: "read" })
      return adapter.getConfig()
    }),
    migrate: procedure.input(z.undefined()).handler(async ({ context: { adapter } }) => {
      const user = await adapter.whoWill({ action: "site", permission: "write" })
      return migrationResults(iterateStreamResponse(adapter.migrateData(user)))
    }),
    can: procedure
      .input(model.CanSchema)
      .handler(({ context: { adapter }, input }) => adapter.can(input)),
  },
  session: {
    signOut: procedure
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.signOut()),
  },
}

export type CmsRouter = typeof router

export function createActionHandler(adapter: OberonAdapter) {
  return createRouterClient(router, { context: { adapter } })
}

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const handler = new RPCHandler(router, {
    plugins: [new SimpleCsrfProtectionHandlerPlugin()],
    interceptors: [
      async ({ request, next }) => {
        try {
          if (!request.url.pathname.startsWith(`${CMS_RPC_PATH}/public/`)) {
            await adapter.will({ action: "site", permission: "read" })
          }
          return await next()
        } catch (error) {
          throw rpcError(error)
        }
      },
    ],
  })
  return {
    async POST(request) {
      const { response } = await handler.handle(request, {
        prefix: CMS_RPC_PATH,
        context: { adapter },
      })
      if (!response) return new Response(null, { status: 404 })
      response.headers.set("Cache-Control", "private, no-store")
      return response
    },
  }
}
