import { getMetaData, getSharedComponentLibrary } from "@oberoncms/core"
import { Render } from "@oberoncms/core/render"

import { actions } from "@/oberon/actions"
import { adapter } from "@/oberon/adapter"
import { clientConfig } from "@/oberon/client.config"

function getActiveHash(value: unknown) {
  return typeof value === "object" &&
    value !== null &&
    "activeHash" in value &&
    (typeof value.activeHash === "string" || value.activeHash === null)
    ? value.activeHash
    : null
}

async function getDynamicStylesheets() {
  try {
    const activeHash = getActiveHash(
      await adapter.getKV({ namespace: "@oberoncms/plugin-tailwind", key: "state" }),
    )

    return activeHash &&
      typeof (await adapter.getKV({
        namespace: "@oberoncms/plugin-tailwind",
        key: `asset:${activeHash}`,
      })) === "string"
      ? [`/cms/api/tailwind/${encodeURIComponent(activeHash)}.css`]
      : []
  } catch {
    return []
  }
}

export async function generateStaticParams() {
  return await adapter.getAllPaths()
}

export async function generateMetadata({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params
  return getMetaData(adapter, path)
}

export default async function OberonRender({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params

  const page = await actions.resolvePath({ key: `/${path.join("/")}` })
  const sharedComponents = await getSharedComponentLibrary(adapter)
  const stylesheets = await getDynamicStylesheets()

  return (
    <>
      {stylesheets.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="oberon-dynamic" />
      ))}
      <Render data={page.data} config={clientConfig} sharedComponents={sharedComponents} />
    </>
  )
}
