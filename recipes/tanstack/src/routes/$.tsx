import { ResolvePathSchema } from "@oberoncms/core"
import { createActionHandler } from "@oberoncms/core/adapter"
import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { renderServerComponent } from "@tanstack/react-start/rsc"

import { adapter, Render } from "../../oberon/adapter"
import { applyCDNHeaders } from "../../oberon/vercel"

const getPage = createServerFn({ method: "GET" })
  .middleware([applyCDNHeaders])
  .validator(ResolvePathSchema)
  .handler(async ({ data }) => {
    const page = await createActionHandler(adapter).public.resolvePath(data)

    return await renderServerComponent(<Render data={page.data} />)
  })

function PageSplatRoute() {
  const page = Route.useLoaderData()
  return page
}

export const Route = createFileRoute("/$")({
  server: { middleware: [applyCDNHeaders] },
  loader: ({ params }) => getPage({ data: { path: `/${params._splat ?? ""}` } }),
  component: PageSplatRoute,
})
