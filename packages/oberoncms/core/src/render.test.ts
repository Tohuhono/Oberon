import { describe, expect, fromPartial, it } from "@dev/vitest"
import type { Data, SlotComponent } from "@puckeditor/core"
import { createElement } from "react"
import { renderToReadableStream } from "react-dom/server"

import type { OberonClientConfig, SharedComponentLibrary } from "./lib/dtd"
import { Render } from "./render"

describe(
  "Shared component instance rendering",
  { tags: ["ai", "feature-shared-components"] },
  () => {
    it("renders distinct instance-owned slot children and resolves components inside the Shared component", async () => {
      const body = "instance_body"
      const library = {
        article: {
          name: "Article",
          tree: {
            root: {},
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
          exposures: [{ key: body, nodeId: "container", prop: "content", label: "Body" }],
          defaults: {},
        },
        header: {
          name: "Site header",
          tree: {
            root: {},
            content: [
              {
                type: "SharedComponent",
                props: { id: "navigation-in-header", sharedComponentKey: "navigation" },
              },
            ],
          },
          exposures: [],
          defaults: {},
        },
        navigation: {
          name: "Main navigation",
          tree: {
            root: {},
            content: [{ type: "Text", props: { id: "navigation", text: "Main navigation" } }],
          },
          exposures: [],
          defaults: {},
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
          type: "SharedComponent",
          props: {
            id: text,
            sharedComponentKey: "article",
            [body]: [
              { type: "Text", props: { id: `${text}-child`, text } },
              ...(text === "First"
                ? [
                    {
                      type: "SharedComponent",
                      props: { id: "header-in-article", sharedComponentKey: "header" },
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
        type: "SharedComponent",
        props: { id: `ref-${key}`, sharedComponentKey: key },
      })
      const library: SharedComponentLibrary = {
        header: {
          name: "Site header",
          tree: {
            root: {},
            content: [
              { type: "Text", props: { id: "valid", text: "Header content" } },
              reference("navigation"),
            ],
          },
          exposures: [],
          defaults: {},
        },
        navigation: {
          name: "Main navigation",
          tree: { root: {}, content: [reference("header"), reference("missing")] },
          exposures: [],
          defaults: {},
        },
      }
      const appConfig = fromPartial<OberonClientConfig>({
        components: {
          Text: { render: ({ text }: { text: string }) => createElement("p", null, text) },
        },
      })
      const data = { root: {}, content: [reference("header")] }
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
      const sharedComponents = {
        banner: {
          name: "Banner",
          tree: {
            root: {},
            content: [
              { type: "Text", props: { id: "explicit", text: "Overridden source text" } },
              { type: "Text", props: { id: "authored", text: "Authored text" } },
              { type: "Text", props: { id: "registered" } },
            ],
          },
          exposures: [
            { key: "explicit", nodeId: "explicit", prop: "text", label: "Heading" },
            { key: "authored", nodeId: "authored", prop: "text", label: "Caption" },
            { key: "registered", nodeId: "registered", prop: "text", label: "Footer" },
          ],
          defaults: { explicit: "Published default" },
        },
      }
      const data = {
        root: {},
        content: [
          { type: "SharedComponent", props: { id: "banner", sharedComponentKey: "banner" } },
        ],
      }
      const result = await Render({ config, data, sharedComponents })
      const html = await new Response(await renderToReadableStream(result)).text()

      expect(html).toContain("Published default")
      expect(html).toContain("Authored text")
      expect(html).toContain("Registered text")
      expect(html).not.toContain("Overridden source text")
    })
  },
)
