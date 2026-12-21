import { createRouterClient, ORPCError, os } from "@orpc/server"
import { RPCHandler } from "@orpc/server/fetch"
import { BatchHandlerPlugin, SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins"
import { iterateStreamResponse } from "@tohuhono/utils"
import { z } from "zod"

import * as model from "../lib/dtd"
import {
  CMS_RPC_PATH,
  INITIAL_DATA,
  PermissionError,
  ResponseError,
  type AdapterActionGroup,
  type AdapterPermission,
  type OberonAdapter,
  type OberonHandler,
} from "../lib/dtd"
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
  createdBy: string,
  component: z.infer<typeof model.AddComponentSchema>,
) {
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
      createdBy,
    })
  }
  return adapter.createComponent({
    key: component.key,
    type: "shared",
    revisionId,
    data: component.data,
    publish: false,
    createdAt: now,
    createdBy,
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

const requirePermission = (action: AdapterActionGroup, permission: AdapterPermission = "read") =>
  procedure.use(async ({ context, next }) => {
    await context.adapter.will({ action, permission })
    return next()
  })

const requireUser = (action: AdapterActionGroup, permission: AdapterPermission = "write") =>
  procedure.use(async ({ context, next }) => {
    const user = await context.adapter.whoWill({ action, permission })
    return next({ context: { user } })
  })

const router = {
  public: {
    signIn: procedure
      .input(z.object({ email: z.email() }))
      .handler(({ context: { adapter }, input }) => adapter.signIn(input)),
  },
  pages: {
    list: requirePermission("components")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.listPages()),
    add: requireUser("components")
      .input(model.AddPageSchema)
      .handler(async ({ context: { adapter, user }, input }) => {
        await addComponent(adapter, user.email, { type: "page", path: input.path })
      }),
    copy: requireUser("components")
      .input(model.AddPageSchema.extend({ componentKey: model.ComponentKeySchema }))
      .handler(async ({ context: { adapter, user }, input: { componentKey, path } }) => {
        const source = await adapter.getComponent({ key: componentKey })
        const revision =
          source?.type === "page" &&
          (await adapter.getRevision({ componentKey, revisionId: source.latestRevisionId }))
        if (!revision)
          throw new ResponseError(
            "Could not copy the Page. The source Page or Revision is missing.",
          )
        await addComponent(adapter, user.email, { type: "page", path, data: revision.data })
      }),
    rename: requirePermission("pages", "write")
      .input(model.RenamePageSchema)
      .handler(({ context: { adapter }, input }) => adapter.renamePage(input)),
    paths: requirePermission("pages")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.getAllPaths()),
  },
  components: {
    add: requireUser("components")
      .input(model.AddComponentSchema)
      .handler(({ context: { adapter, user }, input }) => addComponent(adapter, user.email, input)),
    delete: requirePermission("components", "write")
      .input(model.DeleteComponentSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.deleteComponent(input)
      }),
    get: requirePermission("components")
      .input(model.GetComponentSchema)
      .handler(({ context: { adapter }, input }) => adapter.getComponent(input)),
    list: requirePermission("components")
      .input(z.object({ type: model.ComponentTypeSchema }))
      .handler(({ context: { adapter }, input }) => adapter.listComponents(input.type)),
    library: requirePermission("components")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => listSharedComponents(adapter)),
    shared: requirePermission("components", "write")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => getSharedComponentLibrary(adapter)),
    document: requirePermission("components", "write")
      .input(z.object({ slug: z.string(), revisionId: model.RevisionIdSchema.optional() }))
      .handler(async ({ context: { adapter }, input: { slug, revisionId } }) => {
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
    publish: requireUser("components")
      .input(
        z.object({
          key: model.ComponentKeySchema,
          revisionId: model.RevisionIdSchema.optional(),
          data: model.PuckDataSchema.optional(),
        }),
      )
      .handler(async ({ context: { adapter, user }, input: { key, revisionId, data } }) => {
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
    unpublish: requireUser("components")
      .input(z.object({ key: model.ComponentKeySchema }))
      .handler(async ({ context: { adapter, user }, input: { key } }) => {
        await adapter.unpublishComponent({
          key,
          updatedAt: new Date(),
          updatedBy: user.email,
        })
      }),
  },
  revisions: {
    get: requirePermission("components")
      .input(model.GetRevisionSchema)
      .handler(({ context: { adapter }, input }) => adapter.getRevision(input)),
    list: requirePermission("components")
      .input(model.ListRevisionsSchema)
      .handler(({ context: { adapter }, input }) => adapter.listRevisions(input)),
    save: requireUser("components")
      .input(z.object({ componentKey: model.ComponentKeySchema, data: model.PuckDataSchema }))
      .handler(({ context: { adapter, user }, input }) =>
        adapter.saveRevision({
          componentKey: input.componentKey,
          revisionId: createTimeOrderedId(),
          data: input.data,
          createdAt: new Date(),
          createdBy: user.email,
        }),
      ),
    restore: requireUser("components")
      .input(
        z.object({ componentKey: model.ComponentKeySchema, revisionId: model.RevisionIdSchema }),
      )
      .handler(({ context: { adapter, user }, input: { componentKey, revisionId } }) =>
        adapter.restoreRevision({
          componentKey,
          revisionId,
          createdBy: user.email,
        }),
      ),
  },
  users: {
    list: requirePermission("users")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.getAllUsers()),
    add: requirePermission("users", "write")
      .input(model.AddUserSchema)
      .handler(async ({ context: { adapter }, input }) => {
        const { email, role } = input
        const { id } = await adapter.addUser({ email, role })
        return { id, email, role }
      }),
    changeRole: requirePermission("users", "write")
      .input(model.ChangeRoleSchema)
      .handler(async ({ context: { adapter }, input }) => {
        const { role, id } = input
        await adapter.changeRole({ role, id })
        return { role, id }
      }),
    delete: requirePermission("users", "write")
      .input(model.DeleteUserSchema)
      .handler(async ({ context: { adapter }, input }) => {
        const { id } = input
        await adapter.deleteUser(input)
        return { id }
      }),
  },
  images: {
    list: requirePermission("images")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.getAllImages()),
    add: requireUser("images")
      .input(model.AddImageSchema)
      .handler(async ({ context: { adapter, user }, input }) => {
        const image = { ...input, updatedAt: new Date(), updatedBy: user.email }
        await adapter.addImage(image)
        return image
      }),
    delete: requirePermission("images", "write")
      .input(model.DeleteImageSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.deleteImage(input)
      }),
  },
  releases: {
    list: requirePermission("releases")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.listReleases()),
    get: requirePermission("releases")
      .input(model.GetReleaseSchema)
      .handler(({ context: { adapter }, input }) => adapter.getRelease(input)),
    create: requireUser("releases")
      .input(model.CreateReleaseSchema)
      .handler(({ context: { adapter, user }, input: { title } }) => {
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
    update: requireUser("releases")
      .input(
        z.object({
          id: model.ReleaseIdSchema,
          title: z.string().trim().min(1, "Release title cannot be empty").optional(),
          entries: z.record(model.ComponentKeySchema, model.ReleaseEntrySchema).optional(),
        }),
      )
      .handler(({ context: { adapter, user }, input: { id, title, entries } }) =>
        adapter.updateRelease({
          id,
          title,
          entries,
          updatedAt: new Date(),
          updatedBy: user.email,
        }),
      ),
    stage: requireUser("releases")
      .input(
        z.object({
          id: model.ReleaseIdSchema,
          componentKey: model.ComponentKeySchema,
          revisionId: model.RevisionIdSchema.optional(),
          data: model.PuckDataSchema.optional(),
        }),
      )
      .handler(
        async ({ context: { adapter, user }, input: { id, componentKey, revisionId, data } }) => {
          if (data) {
            await adapter.will({ action: "components", permission: "write" })
          }
          const release = await adapter.getRelease({ id })
          if (!release) {
            throw new ResponseError(`Release not found: ${id}`)
          }
          const now = new Date()
          let targetRevisionId = revisionId

          if (data) {
            const saved = await adapter.saveRevision({
              componentKey,
              revisionId: createTimeOrderedId(),
              data,
              createdAt: now,
              createdBy: user.email,
            })
            targetRevisionId = saved.revisionId
          } else if (!targetRevisionId) {
            const existing = await adapter.getComponent({ key: componentKey })
            if (!existing) {
              throw new ResponseError(`Component not found: ${componentKey}`)
            }
            targetRevisionId = existing.latestRevisionId
          }

          return adapter.updateRelease({
            id,
            entries: {
              ...release.entries,
              [componentKey]: {
                ...release.entries[componentKey],
                publication: { action: "publish", revisionId: targetRevisionId },
              },
            },
            updatedAt: now,
            updatedBy: user.email,
          })
        },
      ),
    unstage: requireUser("releases")
      .input(z.object({ id: model.ReleaseIdSchema, componentKey: model.ComponentKeySchema }))
      .handler(async ({ context: { adapter, user }, input: { id, componentKey } }) => {
        const release = await adapter.getRelease({ id })
        if (!release) {
          throw new ResponseError(`Release not found: ${id}`)
        }
        const { [componentKey]: _, ...entries } = release.entries
        return adapter.updateRelease({
          id,
          entries,
          updatedAt: new Date(),
          updatedBy: user.email,
        })
      }),
    delete: requirePermission("releases", "write")
      .input(model.DeleteReleaseSchema)
      .handler(async ({ context: { adapter }, input }) => {
        await adapter.deleteRelease(input)
      }),
    publish: requireUser("releases")
      .input(model.GetReleaseSchema)
      .handler(({ context: { adapter, user }, input: { id } }) =>
        adapter.publishRelease({
          id,
          publishedAt: new Date(),
          publishedBy: user.email,
        }),
      ),
  },
  site: {
    config: requirePermission("site")
      .input(z.undefined())
      .handler(({ context: { adapter } }) => adapter.getConfig()),
    migrate: requireUser("site")
      .input(z.undefined())
      .handler(({ context: { adapter, user } }) =>
        migrationResults(iterateStreamResponse(adapter.migrateData(user))),
      ),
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

function withRequestAuth(adapter: OberonAdapter): OberonAdapter {
  let currentUser: ReturnType<OberonAdapter["getCurrentUser"]> | undefined
  const getCurrentUser: OberonAdapter["getCurrentUser"] = () =>
    (currentUser ??= adapter.getCurrentUser())
  const can: OberonAdapter["can"] = async ({ action, permission = "read" }) => {
    if (adapter.hasPermission({ action, permission })) return true
    const user = await getCurrentUser()
    return adapter.hasPermission({ user, action, permission })
  }
  const will: OberonAdapter["will"] = async (data) => {
    if (!(await can(data))) {
      throw new PermissionError("You do not have permission to perform this action")
    }
  }
  const whoWill: OberonAdapter["whoWill"] = async ({ action, permission }) => {
    const user = await getCurrentUser()
    if (user && adapter.hasPermission({ user, action, permission })) return user
    throw new PermissionError("You do not have permission to perform this action")
  }
  return { ...adapter, getCurrentUser, can, will, whoWill }
}

export function createActionHandler(adapter: OberonAdapter) {
  return createRouterClient(router, { context: { adapter } })
}

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const handler = new RPCHandler(router, {
    plugins: [new SimpleCsrfProtectionHandlerPlugin(), new BatchHandlerPlugin()],
    interceptors: [
      async ({ next }) => {
        try {
          return await next()
        } catch (error) {
          throw rpcError(error)
        }
      },
    ],
  })
  return {
    async POST(request) {
      const requestAdapter = withRequestAuth(adapter)
      const pathname = new URL(request.url).pathname
      if (!pathname.startsWith(`${CMS_RPC_PATH}/public/`)) {
        try {
          await requestAdapter.will({ action: "site", permission: "read" })
        } catch (error) {
          if (error instanceof PermissionError) {
            return Response.json(
              { json: { defined: false, code: "FORBIDDEN", status: 403, message: error.message } },
              { status: 403, headers: { "Cache-Control": "private, no-store" } },
            )
          }
          throw error
        }
      }
      const { response } = await handler.handle(request, {
        prefix: CMS_RPC_PATH,
        context: { adapter: requestAdapter },
      })
      if (!response) return new Response(null, { status: 404 })
      response.headers.set("Cache-Control", "private, no-store")
      return response
    },
  }
}
