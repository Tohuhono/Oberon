import { ORPCError, os } from "@orpc/server"
import { RPCHandler } from "@orpc/server/fetch"
import { SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins"
import { z } from "zod"

import {
  AddPageSchema,
  CMS_RPC_PATH,
  PermissionError,
  ResponseError,
  type OberonAdapter,
  type OberonHandler,
} from "../lib/dtd"
import { addComponent } from "./init-action-handler"

const procedure = os.$context<{ adapter: OberonAdapter }>()

const router = {
  pages: {
    list: procedure.input(z.undefined()).handler(async ({ context }) => {
      await context.adapter.will({ action: "components", permission: "read" })
      return context.adapter.listPages()
    }),
    add: procedure.input(AddPageSchema).handler(async ({ context, input }) => {
      await addComponent(context.adapter, { type: "page", path: input.path })
    }),
  },
}

export type CmsRouter = typeof router

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const handler = new RPCHandler(router, {
    plugins: [new SimpleCsrfProtectionHandlerPlugin()],
    interceptors: [
      async ({ context, next }) => {
        try {
          await context.adapter.will({ action: "site", permission: "read" })
          return await next()
        } catch (error) {
          if (error instanceof PermissionError) {
            throw new ORPCError("FORBIDDEN", { message: error.message })
          }
          if (error instanceof ResponseError) {
            throw new ORPCError("BAD_REQUEST", { message: error.message })
          }
          throw error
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
