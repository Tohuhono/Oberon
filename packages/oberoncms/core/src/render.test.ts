import { describe, expect, fromPartial, it } from "@dev/vitest"
import type { Data, SlotComponent } from "@puckeditor/core"
import { createElement, type ReactNode } from "react"
import { renderToReadableStream } from "react-dom/server"

import type { OberonClientConfig, SharedComponentLibrary } from "./lib/dtd"
import { Render } from "./render"

describe(
  "Shared component instance rendering",
  { tags: ["ai", "feature-shared-components"] },
  () => {
    it("renders distinct instance-owned slot children and resolves components inside the Shared component", async () => {
      const body = "instance_body"
      const library: SharedComponentLibrary = {
        "/_shared/article": {
          root: {
            props: {
              title: "Article",
              exposures: [{ key: body, nodeId: "container", prop: "content", label: "Body" }],
            },
          },
          content: [
            {
              type: "Container",
              props: {
                id: "container",
                content: [{ type: "Text", props: { id: "default", text: "Source default" } }],
              },
            },
          ],
        },
        "/_shared/header": {
          root: { props: { title: "Site header", exposures: [] } },
          content: [
            {
              type: "/_shared/navigation",
              props: { id: "navigation-in-header" },
            },
          ],
        },
        "/_shared/navigation": {
          root: { props: { title: "Main navigation", exposures: [] } },
          content: [{ type: "Text", props: { id: "navigation", text: "Main navigation" } }],
        },
      }
      const publicConfig = fromPartial<OberonClientConfig>({
        components: {
          Container: {
            fields: { content: { type: "slot" } },
            resolveData: () => ({ props: { heading: "Resolved title" } }),
            render: ({ content: Slot, heading }: { content: SlotComponent; heading: string }) =>
              createElement("article", null, heading, createElement(Slot)),
          },
          Text: {
            render: ({ text }: { text: string }) => createElement("p", null, text),
          },
        },
      })
      const data: Data = {
        root: {},
        content: ["First", "Second"].map((text) => ({
          type: "/_shared/article",
          props: {
            id: text,
            [body]: [
              { type: "Text", props: { id: `${text}-child`, text } },
              ...(text === "First"
                ? [
                    {
                      type: "/_shared/header",
                      props: { id: "header-in-article" },
                    },
                  ]
                : []),
            ],
          },
        })),
      }

      const result = await Render({ config: publicConfig, data, sharedComponents: library })
      const html = await new Response(await renderToReadableStream(result)).text()

      const [first, second] = html.match(/<article>.*?<\/article>/gsu) ?? []
      expect(first).toContain("Resolved title")
      expect(first).toContain("First")
      expect(first).toContain("Main navigation")
      expect(first).not.toContain("Second")
      expect(second).toContain("Resolved title")
      expect(second).toContain("Second")
      expect(second).not.toContain("Main navigation")
      expect(second).not.toContain("First")
      expect(html).not.toContain("Source default")
    })

    it("renders available content when a Shared component contains missing or circular references", async () => {
      const reference = (key: string) => ({
        type: key,
        props: { id: `ref-${key}` },
      })
      const library: SharedComponentLibrary = {
        "/_shared/header": {
          root: { props: { title: "Site header", exposures: [] } },
          content: [
            { type: "Text", props: { id: "valid", text: "Header content" } },
            reference("/_shared/navigation"),
          ],
        },
        "/_shared/navigation": {
          root: { props: { title: "Main navigation", exposures: [] } },
          content: [reference("/_shared/header"), reference("/_shared/missing")],
        },
      }
      const appConfig = fromPartial<OberonClientConfig>({
        components: {
          Text: { render: ({ text }: { text: string }) => createElement("p", null, text) },
        },
      })
      const data = { root: {}, content: [reference("/_shared/header")] }
      const publicRender = await Render({ config: appConfig, data, sharedComponents: library })
      const publicHtml = await new Response(await renderToReadableStream(publicRender)).text()
      expect(publicHtml.match(/Header content/gu)).toHaveLength(1)
      expect(publicHtml).not.toContain("Circular Shared component reference")
      expect(publicHtml).not.toContain("Shared component unavailable")
    })

    it("renders exposed text defaults when an instance has no saved values", async () => {
      const config = fromPartial<OberonClientConfig>({
        components: {
          Text: {
            fields: { text: { type: "text" } },
            defaultProps: { text: "Registered text" },
            render: ({ text }: { text: string }) => createElement("p", null, text),
          },
        },
      })
      const sharedComponents: SharedComponentLibrary = {
        "/_shared/banner": {
          root: {
            props: {
              title: "Banner",
              exposures: [
                { key: "authored", nodeId: "authored", prop: "text", label: "Caption" },
                { key: "registered", nodeId: "registered", prop: "text", label: "Footer" },
              ],
            },
          },
          content: [
            { type: "Text", props: { id: "authored", text: "Authored text" } },
            { type: "Text", props: { id: "registered" } },
          ],
        },
      }
      const data = {
        root: {},
        content: [
          {
            type: "/_shared/banner",
            props: { id: "banner" },
          },
        ],
      }
      const result = await Render({ config, data, sharedComponents })
      const html = await new Response(await renderToReadableStream(result)).text()

      expect(html).toContain("Authored text")
      expect(html).toContain("Registered text")
    })

    it("does not run Page root resolveData or render during Shared component instance rendering", async () => {
      let rootResolveCount = 0
      let rootRenderCount = 0
      const config = fromPartial<OberonClientConfig>({
        root: {
          resolveData: (root: Data["root"]) => {
            rootResolveCount += 1
            return root
          },
          render: ({ children }: { children: ReactNode }) => {
            rootRenderCount += 1
            return createElement("main", null, children)
          },
        },
        components: {
          Text: {
            render: ({ text }: { text: string }) => createElement("p", null, text),
          },
        },
      })
      const sharedComponents: SharedComponentLibrary = {
        "/_shared/banner": {
          root: { props: { title: "Banner", exposures: [] } },
          content: [{ type: "Text", props: { id: "text", text: "Banner text" } }],
        },
      }
      const data: Data = {
        root: {},
        content: [{ type: "/_shared/banner", props: { id: "banner" } }],
      }

      const result = await Render({ config, data, sharedComponents })
      const html = await new Response(await renderToReadableStream(result)).text()

      expect(html).toContain("Banner text")
      expect(rootResolveCount).toBe(1)
      expect(rootRenderCount).toBe(1)
    })
  },
)
