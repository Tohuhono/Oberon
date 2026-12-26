import { describe, expect, fromPartial, it } from "@dev/vitest"
import { Render as PuckRender, type Data, type SlotComponent } from "@puckeditor/core"
import { Image } from "@tohuhono/ui/image"
import { Link, type LinkComponent } from "@tohuhono/ui/link"
import { createElement, type PropsWithChildren, type ReactNode } from "react"
import { renderToReadableStream } from "react-dom/server"

import { initOberon } from "./adapter/runtime"
import { withSharedComponents } from "./components/shared-components/render"
import type { OberonClientConfig, OberonPlugin, SharedComponentLibrary } from "./lib/dtd"
import { Render } from "./render"
import { OberonRenderProvider } from "./render.client"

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
      expect(publicHtml).not.toContain("Circular Custom component reference")
      expect(publicHtml).not.toContain("Shared component unavailable")
    })

    it("hides the edited Shared component and transitive referrers from the Custom components drawer", () => {
      const library: SharedComponentLibrary = {
        "/_shared/box": {
          root: { props: { title: "Box", exposures: [] } },
          content: [{ type: "Text", props: { id: "box-text", text: "Box" } }],
        },
        "/_shared/card": {
          root: { props: { title: "Card", exposures: [] } },
          content: [{ type: "/_shared/box", props: { id: "card-box" } }],
        },
        "/_shared/badge": {
          root: { props: { title: "Badge", exposures: [] } },
          content: [{ type: "Text", props: { id: "badge-text", text: "Badge" } }],
        },
      }
      const appConfig = fromPartial<OberonClientConfig>({
        components: {
          Text: { render: ({ text }: { text: string }) => createElement("p", null, text) },
        },
      })

      const sharedEditConfig = withSharedComponents(appConfig, library, PuckRender, {
        mode: "edit",
        componentKey: "/_shared/box",
        componentType: "shared",
      })
      expect(sharedEditConfig.categories?.["Custom components"]?.components).toEqual([
        "/_shared/badge",
      ])
      expect(sharedEditConfig.categories?._excludedSharedComponents).toEqual({
        visible: false,
        components: ["/_shared/box", "/_shared/card"],
      })
      expect(Object.keys(sharedEditConfig.components)).toEqual(
        expect.arrayContaining(["/_shared/box", "/_shared/card", "/_shared/badge"]),
      )

      const pageEditConfig = withSharedComponents(appConfig, library, PuckRender, {
        mode: "edit",
        componentKey: "page-home",
        componentType: "page",
      })
      expect(pageEditConfig.categories?.["Custom components"]?.components).toEqual([
        "/_shared/box",
        "/_shared/card",
        "/_shared/badge",
      ])
      expect(pageEditConfig.categories?._excludedSharedComponents).toBeUndefined()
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

describe("Published Render providers", { tags: ["ai", "feature-render-providers"] }, () => {
  const createPageConfig = () =>
    fromPartial<OberonClientConfig>({
      version: 1,
      components: {
        Card: {
          render: () =>
            createElement(
              "section",
              null,
              createElement(Link, { href: "/about" }, "About"),
              createElement(Image, { src: "/hero.jpg", width: 100, height: 100, alt: "Hero" }),
            ),
        },
      },
    })

  const pageData: Data = {
    root: {},
    content: [{ type: "Card", props: { id: "card-1" } }],
  }

  const baseStoragePlugin: OberonPlugin = () => ({
    name: "storage",
    adapter: {
      listComponents: () => async () => [],
    },
  })

  it("provides LinkContext and ImageContext from enabled plugin renderProviders", async () => {
    const CustomLink: LinkComponent = ({ href, children, ...props }) =>
      createElement("a", { ...props, href, "data-router": "custom" }, children)

    const frameworkPlugin: OberonPlugin = () => ({
      name: "framework",
      renderProvider: ({ children }: PropsWithChildren) =>
        createElement(
          OberonRenderProvider,
          { imageTransform: { cdn: "nextjs" }, linkComponent: CustomLink },
          children,
        ),
    })

    const { Render: BoundRender } = initOberon({
      client: createPageConfig(),
      plugins: [baseStoragePlugin, frameworkPlugin],
    })

    const html = await new Response(
      await renderToReadableStream(await BoundRender({ data: pageData })),
    ).text()

    expect(html).toContain('data-router="custom"')
    expect(html).toContain('href="/about"')
    expect(html).toContain("/_next/image?")
    expect(html).toContain("url=%2Fhero.jpg")
  })

  it("lets later plugins override LinkContext without clobbering earlier ImageContext and skips disabled plugins", async () => {
    const FirstLink: LinkComponent = ({ href, children, ...props }) =>
      createElement("a", { ...props, href, "data-router": "first" }, children)
    const SecondLink: LinkComponent = ({ href, children, ...props }) =>
      createElement("a", { ...props, href, "data-router": "second" }, children)
    const DisabledLink: LinkComponent = ({ href, children, ...props }) =>
      createElement("a", { ...props, href, "data-router": "disabled" }, children)

    const firstPlugin: OberonPlugin = () => ({
      name: "first",
      renderProvider: ({ children }: PropsWithChildren) =>
        createElement(
          OberonRenderProvider,
          { imageTransform: { cdn: "nextjs" }, linkComponent: FirstLink },
          children,
        ),
    })
    const secondPlugin: OberonPlugin = () => ({
      name: "second",
      renderProvider: ({ children }: PropsWithChildren) =>
        createElement(OberonRenderProvider, { linkComponent: SecondLink }, children),
    })
    const disabledPlugin: OberonPlugin = () => ({
      name: "disabled",
      disabled: true,
      renderProvider: ({ children }: PropsWithChildren) =>
        createElement(OberonRenderProvider, { linkComponent: DisabledLink }, children),
    })

    const { Render: BoundRender } = initOberon({
      client: createPageConfig(),
      plugins: [baseStoragePlugin, firstPlugin, secondPlugin, disabledPlugin],
    })

    const html = await new Response(
      await renderToReadableStream(await BoundRender({ data: pageData })),
    ).text()

    expect(html).toContain('data-router="second"')
    expect(html).not.toContain('data-router="first"')
    expect(html).not.toContain('data-router="disabled"')
    expect(html).toContain("/_next/image?")
    expect(html).toContain("url=%2Fhero.jpg")
  })
})
