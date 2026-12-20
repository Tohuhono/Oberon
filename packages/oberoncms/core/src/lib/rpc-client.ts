import { createORPCClient } from "@orpc/client"
import { RPCLink } from "@orpc/client/fetch"
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins"
import type { RouterClient } from "@orpc/server"
import { createTanstackQueryUtils } from "@orpc/tanstack-query"

import type { CmsRouter } from "../adapter/rpc"
import { CMS_RPC_PATH } from "./dtd"

export function createCmsClient(
  url: string | (() => string),
  fetch?: (request: Request) => Promise<Response>,
): RouterClient<CmsRouter> {
  return createORPCClient(
    new RPCLink({
      url,
      fetch,
      plugins: [new SimpleCsrfProtectionLinkPlugin()],
    }),
  )
}

export const actions = createCmsClient(() => window.location.origin + CMS_RPC_PATH)
export const rpc = createTanstackQueryUtils(actions)
