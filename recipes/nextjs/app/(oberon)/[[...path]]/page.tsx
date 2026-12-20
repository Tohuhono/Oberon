import { getMetaData } from "@oberoncms/core"

import { actions } from "@/oberon/actions"
import { adapter, Render } from "@/oberon/adapter"

export async function generateStaticParams() {
  return await adapter.getAllPaths()
}

export async function generateMetadata({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params
  return getMetaData(adapter, path)
}

export default async function OberonRender({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params
  const page = await actions.public.resolvePath({ path: `/${path.join("/")}` })
  return <Render data={page.data} />
}
