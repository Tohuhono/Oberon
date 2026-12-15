import { describe, expect, fromPartial, it } from "@dev/vitest"
import type { OberonAdapter, OberonClientConfig, OberonPlugin } from "@oberoncms/core"
import { initOberon } from "@oberoncms/core/adapter"
import { ImageContext } from "@tohuhono/ui/image"
import { LinkContext, type LinkComponent } from "@tohuhono/ui/link"
import { useContext } from "react"
import { renderToReadableStream } from "react-dom/server"

import { plugin as tanstackPlugin } from "./index"
import { TohuhonoLink } from "./render-provider.client"

const getAdapter = () => fromPartial<OberonAdapter>({})

const storagePlugin: OberonPlugin = () => ({
  name: "storage",
  adapter: {
    listComponents: () => async () => [],
  },
})

describe("tanstack plugin render provider", { tags: ["ai", "feature-render-providers"] }, () => {
  it("contributes renderProvider only in runtime phase", () => {
    expect(tanstackPlugin({ getAdapter, phase: "bootstrap" }).renderProvider).toBeUndefined()
    expect(tanstackPlugin({ getAdapter, phase: "runtime" }).renderProvider).toBeTypeOf("function")
  })

  it("provides TohuhonoLink to published Render without overriding outer ImageContext", async () => {
    let observedLink: LinkComponent | undefined
    let observedImageTransform: unknown

    function Probe() {
      observedLink = useContext(LinkContext)
      observedImageTransform = useContext(ImageContext)
      return <p>ok</p>
    }

    const { Render } = initOberon({
      client: fromPartial<OberonClientConfig>({
        version: 1,
        components: {
          Probe: { render: () => <Probe /> },
        },
      }),
      plugins: [storagePlugin, tanstackPlugin],
    })

    const html = await new Response(
      await renderToReadableStream(
        <ImageContext.Provider value={{ cdn: "cloudinary" }}>
          {await Render({
            data: {
              root: {},
              content: [{ type: "Probe", props: { id: "probe-1" } }],
            },
          })}
        </ImageContext.Provider>,
      ),
    ).text()

    expect(html).toContain("ok")
    expect(observedLink).toBe(TohuhonoLink)
    expect(observedImageTransform).toEqual({ cdn: "cloudinary" })
  })
})
