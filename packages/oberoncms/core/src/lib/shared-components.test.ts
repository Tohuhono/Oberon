import { describe, expect, fromPartial, it, vi } from "@dev/vitest"
import { Render as PuckRender, type Config } from "@puckeditor/core"
import { createElement, type ReactNode } from "react"
import { renderToReadableStream } from "react-dom/server"

import { withSharedComponents } from "../components/shared-components/render"
import {
  AddComponentSchema,
  type OberonAdapter,
  type OberonSharedComponentRecord,
  type PageData,
  type SharedComponentLibrary,
} from "./dtd"
import {
  countSharedComponentReferences,
  createExposedPropKey,
  createSharedComponent,
  getExposableFields,
  getExposureField,
  getSharedComponentLibrary,
  getSharedInstanceProps,
  isExposedPropKey,
  isSharedComponentKey,
  listSharedComponents,
  removeSharedExposure,
  renameSharedExposure,
  toggleSharedExposure,
} from "./shared-components"

const baseConfig = fromPartial<Config>({
  root: {
    render: ({ children }: { children: ReactNode }) => createElement("main", null, children),
  },
  components: {
    Text: {
      fields: {
        id: { type: "text" },
        puck: { type: "text" },
        text: { type: "text", label: "Copy" },
        className: { type: "text", label: "Classes" },
      },
      defaultProps: { text: "Default copy" },
      render: ({ text }: { text: string }) => createElement("p", null, text),
    },
    Container: {
      fields: {
        content: { type: "slot", label: "Body" },
      },
      render: ({ content: Slot }: { content: () => ReactNode }) =>
        createElement("section", null, createElement(Slot)),
    },
  },
})

describe("Shared components domain module", { tags: ["ai", "feature-shared-components"] }, () => {
  it("mints exposed prop keys and matches them without leaking the format", () => {
    const classKey = createExposedPropKey("className")
    const textKey = createExposedPropKey("text")

    expect(isExposedPropKey(classKey, "className")).toBe(true)
    expect(isExposedPropKey(classKey, "text")).toBe(false)
    expect(isExposedPropKey(textKey, "text")).toBe(true)
    expect(isExposedPropKey("className", "className")).toBe(false)
    expect(isExposedPropKey("className__", "className")).toBe(false)
    expect(isExposedPropKey(undefined, "className")).toBe(false)
    expect(isExposedPropKey(42, "className")).toBe(false)
  })

  it("toggles, renames, and removes exposures while preserving keys across renames", () => {
    const exposed = toggleSharedExposure(
      [],
      { nodeId: "heading-1", prop: "text", label: "Heading" },
      true,
    )
    expect(exposed).toHaveLength(1)
    const [first] = exposed
    expect(first).toMatchObject({ nodeId: "heading-1", prop: "text", label: "Heading" })
    if (!first) return
    expect(isExposedPropKey(first.key, "text")).toBe(true)

    const duplicate = toggleSharedExposure(
      exposed,
      { nodeId: "heading-1", prop: "text", label: "Ignored" },
      true,
    )
    expect(duplicate).toBe(exposed)

    const renamed = renameSharedExposure(exposed, first.key, "Banner title")
    expect(renamed).toEqual([{ ...first, label: "Banner title" }])

    const unexposed = toggleSharedExposure(renamed, { nodeId: "heading-1", prop: "text" }, false)
    expect(unexposed).toEqual([])

    const removed = removeSharedExposure(renamed, first.key)
    expect(removed).toEqual([])
  })

  it("filters out reserved props and Shared component instances when discovering exposable fields", () => {
    const textNode = { type: "Text", props: { id: "t1", text: "Hello" } }
    const sharedNode = { type: "/_shared/banner", props: { id: "s1" } }

    expect(getExposableFields(textNode, baseConfig).map(([prop]) => prop)).toEqual([
      "text",
      "className",
    ])
    expect(getExposableFields(sharedNode, baseConfig)).toEqual([])
    expect(getExposureField(textNode, "id", baseConfig)).toBeUndefined()
    expect(getExposureField(textNode, "puck", baseConfig)).toBeUndefined()
    expect(getExposureField(textNode, "text", baseConfig)).toEqual({
      type: "text",
      label: "Copy",
    })
    expect(getExposureField(sharedNode, "text", baseConfig)).toBeUndefined()
  })

  it("creates a valid initial Shared component record", () => {
    const created = createSharedComponent("  Site header  ")

    expect(isSharedComponentKey(created.key)).toBe(true)
    expect(created.type).toBe("shared")
    expect(created.data).toEqual({
      content: [],
      root: { props: { title: "Site header", exposures: [] } },
    })
    expect(AddComponentSchema.safeParse(created).success).toBe(true)
  })

  it("loads Shared component records and published-only library maps from the adapter", async () => {
    const revId = "01900000-0000-7000-8000-000000000001"
    const now = new Date("2026-01-01T00:00:00Z")
    const sharedRecord: OberonSharedComponentRecord = {
      key: "/_shared/hero",
      type: "shared",
      latestRevisionId: revId,
      publishedRevisionId: revId,
      publishedData: { content: [], root: { props: { title: "Hero", exposures: [] } } },
      data: { content: [], root: { props: { title: "Hero", exposures: [] } } },
      updatedAt: now,
      updatedBy: "editor@example.test",
      publishedAt: now,
      publishedBy: "editor@example.test",
    }
    const unpublishedRecord: OberonSharedComponentRecord = {
      key: "/_shared/draft",
      type: "shared",
      latestRevisionId: revId,
      publishedRevisionId: null,
      publishedData: null,
      data: { content: [], root: { props: { title: "Draft", exposures: [] } } },
      updatedAt: now,
      updatedBy: "editor@example.test",
      publishedAt: null,
      publishedBy: null,
    }
    const adapter = fromPartial<OberonAdapter>({
      listComponents: async () => [
        {
          key: "/_shared/hero",
          type: "shared",
          latestRevisionId: revId,
          publishedRevisionId: revId,
          updatedAt: now,
          updatedBy: sharedRecord.updatedBy,
          publishedAt: now,
          publishedBy: sharedRecord.updatedBy,
        },
        {
          key: "/_shared/draft",
          type: "shared",
          latestRevisionId: revId,
          publishedRevisionId: null,
          updatedAt: now,
          updatedBy: sharedRecord.updatedBy,
          publishedAt: null,
          publishedBy: null,
        },
        {
          key: "/_shared/missing",
          type: "shared",
          latestRevisionId: revId,
          publishedRevisionId: null,
          updatedAt: now,
          updatedBy: sharedRecord.updatedBy,
          publishedAt: null,
          publishedBy: null,
        },
      ],
      getComponent: async ({ key }: { key: string }) =>
        key === "/_shared/hero"
          ? sharedRecord
          : key === "/_shared/draft"
            ? unpublishedRecord
            : null,
      getPublishedComponent: vi.fn(async ({ key }: { key: string }) =>
        key === "/_shared/hero"
          ? {
              key: sharedRecord.key,
              type: "shared" as const,
              publishedRevisionId: revId,
              publishedData: sharedRecord.data,
              publishedAt: now,
              publishedBy: sharedRecord.updatedBy,
            }
          : null,
      ),
      getRevision: async ({ componentKey }: { componentKey: string }) =>
        componentKey === "/_shared/draft"
          ? {
              componentKey,
              revisionId: revId,
              data: unpublishedRecord.data,
              createdAt: now,
              createdBy: unpublishedRecord.updatedBy,
            }
          : null,
    })

    await expect(listSharedComponents(adapter)).resolves.toEqual([sharedRecord, unpublishedRecord])
    await expect(getSharedComponentLibrary(adapter)).resolves.toEqual({
      "/_shared/hero": sharedRecord.data,
    })
    expect(adapter.getPublishedComponent).toHaveBeenCalledWith({ key: "/_shared/hero" })
    expect(adapter.getPublishedComponent).toHaveBeenCalledWith({ key: "/_shared/draft" })
    expect(adapter.getPublishedComponent).toHaveBeenCalledWith({ key: "/_shared/missing" })
  })

  it("derives instance fields and defaults for authored, registered, empty, and slot exposures", () => {
    const sharedData: PageData = {
      root: {
        props: {
          title: "Card",
          exposures: [
            { key: "text__authored", nodeId: "t1", prop: "text", label: "Title" },
            { key: "text__default", nodeId: "t2", prop: "text", label: "Subtitle" },
            { key: "className__empty", nodeId: "t2", prop: "className", label: "Style" },
            { key: "content__slot", nodeId: "c1", prop: "content", label: "Body" },
            { key: "text__missing", nodeId: "gone", prop: "text", label: "Missing" },
          ],
        },
      },
      content: [
        { type: "Text", props: { id: "t1", text: "Authored" } },
        { type: "Text", props: { id: "t2" } },
        {
          type: "Container",
          props: {
            id: "c1",
            content: [{ type: "Text", props: { id: "inside", text: "Source child" } }],
          },
        },
      ],
    }

    const { fields, defaultProps } = getSharedInstanceProps(sharedData, baseConfig)

    expect(Object.keys(fields)).toEqual([
      "text__authored",
      "text__default",
      "className__empty",
      "content__slot",
    ])
    expect(fields.text__authored?.label).toBe("Title")
    expect(defaultProps).toEqual({
      text__authored: "Authored",
      text__default: "Default copy",
      className__empty: "",
      content__slot: [],
    })
  })

  it("counts distinct Consumer references across nested Exposed slots and ignores self-references", () => {
    const bodyKey = createExposedPropKey("content")
    const consumers: Array<{ key: string; data: PageData }> = [
      {
        key: "/_shared/layout",
        data: {
          root: {
            props: {
              title: "Layout",
              exposures: [{ key: bodyKey, nodeId: "c1", prop: "content", label: "Body" }],
            },
          },
          content: [{ type: "Container", props: { id: "c1", content: [] } }],
        },
      },
      {
        key: "/_shared/badge",
        data: {
          root: { props: { title: "Badge", exposures: [] } },
          content: [{ type: "/_shared/badge", props: { id: "self" } }],
        },
      },
      {
        key: "/_shared/card",
        data: {
          root: { props: { title: "Card", exposures: [] } },
          content: [
            {
              type: "/_shared/layout",
              props: {
                id: "layout-1",
                [bodyKey]: [
                  { type: "/_shared/badge", props: { id: "b1" } },
                  { type: "/_shared/badge", props: { id: "b2" } },
                ],
              },
            },
          ],
        },
      },
      {
        key: "/about",
        data: {
          root: {},
          content: [{ type: "/_shared/badge", props: { id: "b3" } }],
        },
      },
    ]

    const counts = countSharedComponentReferences(consumers, baseConfig)

    expect(counts.get("/_shared/layout")).toBe(1)
    expect(counts.get("/_shared/badge")).toBe(2)
    expect(counts.get("/_shared/card")).toBeUndefined()
  })

  it("builds mode-aware Puck configs and renders circular reference notice in edit mode", async () => {
    const previewRoot: Config["root"] = {
      render: ({ children }: { children?: ReactNode }) =>
        createElement("div", { "data-preview": "true" }, children),
    }
    const library: SharedComponentLibrary = {
      "/_shared/loop": {
        root: { props: { title: "Looping block", exposures: [] } },
        content: [{ type: "/_shared/loop", props: { id: "self-loop" } }],
      },
    }

    const editShared = withSharedComponents(baseConfig, library, PuckRender, {
      mode: "edit",
      componentType: "shared",
    })
    const editPage = withSharedComponents(baseConfig, library, PuckRender, {
      mode: "edit",
      componentType: "page",
    })
    const previewShared = withSharedComponents(baseConfig, library, PuckRender, {
      mode: "preview",
      componentType: "shared",
      previewRoot,
    })
    const previewPageWithRoot = withSharedComponents(baseConfig, library, PuckRender, {
      mode: "preview",
      componentType: "page",
      previewRoot,
    })
    const previewPageWithoutRoot = withSharedComponents(
      { ...baseConfig, root: undefined },
      library,
      PuckRender,
      {
        mode: "preview",
        componentType: "page",
        previewRoot,
      },
    )

    expect(editShared.root).toBeUndefined()
    expect(editPage.root).toBe(baseConfig.root)
    expect(previewShared.root).toBe(previewRoot)
    expect(previewPageWithRoot.root).toBe(baseConfig.root)
    expect(previewPageWithoutRoot.root).toBe(previewRoot)
    expect(editShared.categories?.["Shared components"]?.components).toEqual(["/_shared/loop"])

    const loopComponent = editShared.components["/_shared/loop"]
    const rendered = loopComponent?.render({
      id: "inst-1",
      puck: {
        isEditing: true,
        dragRef: null,
        renderDropZone: () => createElement("div"),
        metadata: { sharedComponentStack: ["/_shared/loop"] },
      },
    })
    const html = await new Response(await renderToReadableStream(rendered)).text()
    expect(html).toContain("Circular Shared component reference: Looping block")
  })
})
