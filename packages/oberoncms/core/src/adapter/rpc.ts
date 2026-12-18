import { ORPCError, os } from "@orpc/server"
import { BodyLimitPlugin, RPCHandler } from "@orpc/server/fetch"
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

const MAX_RPC_BODY_BYTES = 1024 * 1024

const procedure = os.$context<{ adapter: OberonAdapter }>().use(async ({ context, next }) => {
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
})

const router = {
  listPages: procedure.input(z.undefined()).handler(async ({ context }) => {
    await context.adapter.will({ action: "components", permission: "read" })
    return context.adapter.listPages()
  }),
  addPage: procedure.input(AddPageSchema).handler(async ({ context, input }) => {
    await addComponent(context.adapter, { type: "page", path: input.path })
  }),
}

export type CmsRouter = typeof router

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const handler = new RPCHandler(router, {
    plugins: [
      new SimpleCsrfProtectionHandlerPlugin(),
      new BodyLimitPlugin({ maxBodySize: MAX_RPC_BODY_BYTES }),
    ],
  })
  return {
    async POST(request) {
      // Next.js proxies the request. The Fetch body limit plugin needs a native Request.
      const { url, method, headers, body, signal } = request
      const init = { method, headers, body, signal, duplex: "half" as const }
      const { response } = await handler.handle(new Request(url, init), {
        prefix: CMS_RPC_PATH,
        context: { adapter },
      })
      if (!response) return new Response(null, { status: 404 })
      response.headers.set("Cache-Control", "private, no-store")
      return response
    },
  }
}
