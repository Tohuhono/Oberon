import { ORPCError, os } from "@orpc/server"
import { RPCHandler } from "@orpc/server/fetch"
import { SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins"
import { z } from "zod"

import * as model from "../lib/dtd"
import {
  CMS_RPC_PATH,
  PermissionError,
  ResponseError,
  type OberonAdapter,
  type OberonHandler,
} from "../lib/dtd"
import { createActionHandler, CopyPageSchema, DocumentSchema } from "./init-action-handler"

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

const procedure = os.$context<{ actions: ReturnType<typeof createActionHandler> }>()
const router = {
  pages: {
    list: procedure.input(z.undefined()).handler(({ context }) => context.actions.listPages()),
    add: procedure.input(model.AddPageSchema).handler(async ({ context, input }) => {
      await context.actions.addComponent({ type: "page", path: input.path })
    }),
    copy: procedure
      .input(CopyPageSchema)
      .handler(({ context, input }) => context.actions.copyPage(input)),
    rename: procedure
      .input(model.RenamePageSchema)
      .handler(({ context, input }) => context.actions.renamePage(input)),
    paths: procedure
      .input(model.GetAllPathsSchema)
      .handler(({ context }) => context.actions.getAllPaths()),
  },
  components: {
    add: procedure
      .input(model.AddComponentSchema)
      .handler(({ context, input }) => context.actions.addComponent(input)),
    delete: procedure
      .input(model.DeleteComponentSchema)
      .handler(({ context, input }) => context.actions.deleteComponent(input)),
    get: procedure
      .input(model.GetComponentSchema)
      .handler(({ context, input }) => context.actions.getComponent(input)),
    list: procedure
      .input(model.ListComponentsSchema)
      .handler(({ context, input }) => context.actions.listComponents(input)),
    library: procedure.input(z.undefined()).handler(({ context }) => context.actions.library()),
    shared: procedure.input(z.undefined()).handler(({ context }) => context.actions.shared()),
    document: procedure
      .input(DocumentSchema)
      .handler(({ context, input }) => context.actions.document(input)),
    publish: procedure
      .input(model.PublishComponentSchema)
      .handler(({ context, input }) => context.actions.publishComponent(input)),
    unpublish: procedure
      .input(model.UnpublishComponentSchema)
      .handler(({ context, input }) => context.actions.unpublishComponent(input)),
  },
  revisions: {
    get: procedure
      .input(model.GetRevisionSchema)
      .handler(({ context, input }) => context.actions.getRevision(input)),
    list: procedure
      .input(model.ListRevisionsSchema)
      .handler(({ context, input }) => context.actions.listRevisions(input)),
    save: procedure
      .input(model.SaveRevisionSchema)
      .handler(({ context, input }) => context.actions.saveRevision(input)),
    restore: procedure
      .input(model.RestoreRevisionSchema)
      .handler(({ context, input }) => context.actions.restoreRevision(input)),
  },
  users: {
    list: procedure
      .input(model.GetAllUsersSchema)
      .handler(({ context }) => context.actions.getAllUsers()),
    add: procedure
      .input(model.AddUserSchema)
      .handler(({ context, input }) => context.actions.addUser(input)),
    changeRole: procedure
      .input(model.ChangeRoleSchema)
      .handler(({ context, input }) => context.actions.changeRole(input)),
    delete: procedure
      .input(model.DeleteUserSchema)
      .handler(({ context, input }) => context.actions.deleteUser(input)),
  },
  images: {
    list: procedure
      .input(model.GetAllImagesSchema)
      .handler(({ context }) => context.actions.getAllImages()),
    add: procedure
      .input(model.AddImageSchema)
      .handler(({ context, input }) => context.actions.addImage(input)),
    delete: procedure
      .input(model.DeleteImageSchema)
      .handler(({ context, input }) => context.actions.deleteImage(input)),
  },
  releases: {
    list: procedure
      .input(model.ListReleasesSchema)
      .handler(({ context }) => context.actions.listReleases()),
    get: procedure
      .input(model.GetReleaseSchema)
      .handler(({ context, input }) => context.actions.getRelease(input)),
    create: procedure
      .input(model.CreateReleaseSchema)
      .handler(({ context, input }) => context.actions.createRelease(input)),
    update: procedure
      .input(model.UpdateReleaseSchema)
      .handler(({ context, input }) => context.actions.updateRelease(input)),
    delete: procedure
      .input(model.DeleteReleaseSchema)
      .handler(({ context, input }) => context.actions.deleteRelease(input)),
    publish: procedure
      .input(model.PublishReleaseSchema)
      .handler(({ context, input }) => context.actions.publishRelease(input)),
  },
  site: {
    config: procedure
      .input(model.GetConfigSchema)
      .handler(({ context }) => context.actions.getConfig()),
    migrate: procedure
      .input(model.MigrateDataSchema)
      .handler(async ({ context }) => migrationResults(await context.actions.migrateData())),
    can: procedure
      .input(model.CanSchema)
      .handler(({ context, input }) => context.actions.can(input)),
  },
  session: {
    current: procedure.input(z.undefined()).handler(({ context }) => context.actions.session()),
    signOut: procedure
      .input(model.SignOutSchema)
      .handler(({ context }) => context.actions.signOut()),
  },
}
export type CmsRouter = typeof router

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const actions = createActionHandler(adapter)
  const handler = new RPCHandler(router, {
    plugins: [new SimpleCsrfProtectionHandlerPlugin()],
    interceptors: [
      async ({ next }) => {
        try {
          await adapter.will({ action: "site", permission: "read" })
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
        context: { actions },
      })
      if (!response) return new Response(null, { status: 404 })
      response.headers.set("Cache-Control", "private, no-store")
      return response
    },
  }
}
