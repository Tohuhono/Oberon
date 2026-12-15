import { describe, expect, fromPartial, it } from "@dev/vitest"
import type { OberonAdapter, OberonClientConfig, OberonPlugin } from "@oberoncms/core"
import { initOberon } from "@oberoncms/core/adapter"
import { Image, ImageContext } from "@tohuhono/ui/image"
import { LinkContext, type LinkComponent } from "@tohuhono/ui/link"
import NextLink from "next/link"
import { useContext } from "react"
import { renderToReadableStream } from "react-dom/server"

import { plugin as nextjsPlugin } from "./index"

const getAdapter = () => fromPartial<OberonAdapter>({})

const storagePlugin: OberonPlugin = () => ({
  name: "storage",
  adapter: {
    listComponents: () => async () => [],
  },
})

describe("nextjs plugin render provider", { tags: ["ai", "feature-render-providers"] }, () => {
  it("contributes renderProvider only in runtime phase", () => {
    expect(nextjsPlugin({ getAdapter, phase: "bootstrap" }).renderProvider).toBeUndefined()
    expect(nextjsPlugin({ getAdapter, phase: "runtime" }).renderProvider).toBeTypeOf("function")
  })

  it("provides NextLink and nextjs imageTransform to published Render", async () => {
    let observedLink: LinkComponent | undefined
    let observedImageTransform: unknown

    function Probe() {
      observedLink = useContext(LinkContext)
      observedImageTransform = useContext(ImageContext)
      return <Image src="/photo.jpg" width={100} height={100} alt="Photo" />
    }

    const { Render } = initOberon({
      client: fromPartial<OberonClientConfig>({
        version: 1,
        components: {
          Probe: { render: () => <Probe /> },
        },
      }),
      plugins: [storagePlugin, nextjsPlugin],
    })

    const html = await new Response(
      await renderToReadableStream(
        await Render({
          data: {
            root: {},
            content: [{ type: "Probe", props: { id: "probe-1" } }],
          },
        }),
      ),
    ).text()

    expect(observedLink).toBe(NextLink)
    expect(observedImageTransform).toEqual({ cdn: "nextjs" })
    expect(html).toContain("/_next/image?")
    expect(html).toContain("url=%2Fphoto.jpg")
  })
})
