import { ORPCError, os } from "@orpc/server"
import { BodyLimitPlugin, RPCHandler } from "@orpc/server/fetch"
import { SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins"
import { z } from "zod"

import {
  AddPageSchema,
  CMS_RPC_PATH,
  ResponseError,
  type OberonAdapter,
  type OberonHandler,
} from "../lib/dtd"
import { addComponent, listPages } from "./init-action-handler"

const procedure = os.$context<{ adapter: OberonAdapter }>().use(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    if (error instanceof ResponseError) {
      throw new ORPCError("BAD_REQUEST", { message: error.message })
    }
    throw error
  }
})

const router = {
  listPages: procedure.input(z.undefined()).handler(({ context }) => listPages(context.adapter)),
  addPage: procedure.input(AddPageSchema).handler(async ({ context, input }) => {
    await context.adapter.will({ action: "site", permission: "read" })
    await addComponent(context.adapter, { type: "page", path: input.path })
  }),
}

export type CmsRouter = typeof router

export function createRpcHandler(adapter: OberonAdapter): OberonHandler {
  const handler = new RPCHandler(router, {
    plugins: [
      new SimpleCsrfProtectionHandlerPlugin(),
      new BodyLimitPlugin({ maxBodySize: 16 * 1024 }),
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
