import { OberonClientContextRequestSchema } from "@oberoncms/core"
import { getOberonClientContext } from "@oberoncms/core/provider"
import { createServerFn } from "@tanstack/react-start"

import { adapter } from "./adapter"
export const getCmsContext = createServerFn({ method: "GET" })
  .validator(OberonClientContextRequestSchema)
  .handler(({ data }) => getOberonClientContext({ adapter, ...data }))
