import { describe, expect, fromPartial, it, vi } from "@dev/vitest"

import { getOberonClientContext } from "../provider"
import type { ComponentType, OberonAdapter, OberonComponentMeta, OberonRelease } from "./dtd"
import {
  createReleasePreviewHandler,
  getActivePreviewRelease,
  RELEASE_PREVIEW_COOKIE,
} from "./releases"

const baseDate = new Date("2026-01-01T00:00:00.000Z")

function makeRelease(overrides: Partial<OberonRelease> = {}): OberonRelease {
  return {
    id: "rel-1",
    title: "Launch",
    status: "open",
    previewSecret: null,
    entries: {},
    createdAt: baseDate,
    createdBy: "editor",
    updatedAt: baseDate,
    updatedBy: "editor",
    publishedAt: null,
    publishedBy: null,
    ...overrides,
  }
}

function previewAdapter(release: OberonRelease, published: string[]) {
  return fromPartial<OberonAdapter>({
    can: async () => true,
    will: async () => {},
    listPages: async () => [
      { componentKey: "home", path: "/" },
      { componentKey: "about", path: "/about" },
      { componentKey: "draft", path: "/draft" },
      { componentKey: "news", path: "/news" },
    ],
    listComponents: async (type?: ComponentType) =>
      type === "page"
        ? ["home", "about", "draft", "news"].map((key) =>
            fromPartial<OberonComponentMeta>({
              key,
              type: "page",
              publishedRevisionId: published.includes(key) ? "rev-1" : null,
            }),
          )
        : [],
    listReleases: async () => [release],
    getRelease: async () => release,
    setPreview: vi.fn(async () => {}),
  })
}

describe("Release preview", { tags: ["ai"] }, () => {
  it("uses the current staged Page and ignores a stale destination", async () => {
    const release = makeRelease({
      entries: {
        home: { publication: { action: "unpublish" } },
        draft: { path: "/still-private" },
        news: { path: "/renamed", publication: { action: "publish", revisionId: "rev-2" } },
      },
    })
    const handler = createReleasePreviewHandler(previewAdapter(release, ["home", "about"]))
    const response = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1&to=/about"),
    )
    expect(response.headers.get("location")).toBe("/renamed")
  })

  it("falls back to the home Page or the first published path for a Custom component", async () => {
    const release = makeRelease({
      entries: { "shared:hero": { publication: { action: "publish", revisionId: "rev-2" } } },
    })
    const published = ["home", "about", "news"]
    const handler = createReleasePreviewHandler(previewAdapter(release, published))
    const url = "http://localhost/cms/api/release-preview?release=rel-1"
    expect((await handler.GET!(new Request(url))).headers.get("location")).toBe("/")
    published.shift()
    expect((await handler.GET!(new Request(url))).headers.get("location")).toBe("/about")
  })

  it("disables preview and leaves the session unchanged if no Page will be published", async () => {
    const release = makeRelease({ entries: { home: { publication: { action: "unpublish" } } } })
    const adapter = previewAdapter(release, ["home"])
    const context = await getOberonClientContext({ adapter, path: ["releases"], searchParams: {} })
    expect(context.data).toMatchObject({ releases: [{ canPreview: false }] })
    const handler = createReleasePreviewHandler(adapter)
    const response = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1"),
    )
    expect(response.status).toBe(404)
    expect(response.headers.has("set-cookie")).toBe(false)
    expect(adapter.setPreview).not.toHaveBeenCalled()
  })

  it("denies Release readers both entry and active preview resolution", async () => {
    const adapter = {
      ...previewAdapter(makeRelease(), ["home"]),
      can: async ({ permission }: Parameters<OberonAdapter["can"]>[0]) => permission !== "write",
      getRelease: vi.fn(async () => makeRelease({})),
      getPreview: async () => "rel-1",
      setPreview: vi.fn(async () => {}),
    }
    const context = await getOberonClientContext({ adapter, path: ["releases"], searchParams: {} })
    expect(context.data).toMatchObject({ releases: [{ canPreview: false }] })
    const handler = createReleasePreviewHandler(adapter)
    const response = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1"),
    )
    expect(response.status).toBe(403)
    await expect(getActivePreviewRelease(adapter)).resolves.toBeNull()
    expect(adapter.getRelease).not.toHaveBeenCalled()
    expect(adapter.setPreview).not.toHaveBeenCalled()
  })

  it("handles entering and exiting Release preview via the HTTP handler", async () => {
    const adapter = previewAdapter(makeRelease({ entries: { about: { path: "/renamed" } } }), [
      "home",
      "about",
    ])
    const handler = createReleasePreviewHandler(adapter)

    const enter = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1"),
    )
    expect(enter.status).toBe(307)
    expect(enter.headers.get("location")).toBe("/renamed")
    expect(enter.headers.get("set-cookie")).toContain(`${RELEASE_PREVIEW_COOKIE}=rel-1`)
    expect(adapter.setPreview).toHaveBeenCalledWith("rel-1")

    const openRedirectGuard = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1&to=//evil.example"),
    )
    expect(openRedirectGuard.headers.get("location")).toBe("/renamed")

    const exit = await handler.GET!(new Request("http://localhost/cms/api/release-preview?exit=1"))
    expect(exit.status).toBe(307)
    expect(exit.headers.get("location")).toBe("/cms/releases")
    expect(exit.headers.get("set-cookie")).toContain("Max-Age=0")
    expect(adapter.setPreview).toHaveBeenLastCalledWith(null)
  })
})
