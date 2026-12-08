import { describe, expect, it, vi } from "@dev/vitest"

import type { OberonPageMeta, OberonRelease, OberonSharedComponentRecord } from "./dtd"
import {
  createReleasePreviewHandler,
  getReleaseComponentLabel,
  getReleasePreviewHref,
  readReleasePreviewCookie,
  RELEASE_PREVIEW_COOKIE,
} from "./releases"

const baseDate = new Date("2026-01-01T00:00:00.000Z")

function makePage(overrides: Partial<OberonPageMeta> = {}): OberonPageMeta {
  return {
    key: "page-1",
    path: "/about",
    type: "page",
    latestRevisionId: "rev-2",
    publishedRevisionId: "rev-1",
    updatedAt: baseDate,
    updatedBy: "editor",
    publishedAt: baseDate,
    publishedBy: "editor",
    ...overrides,
  }
}

function makeShared(
  overrides: Partial<OberonSharedComponentRecord> = {},
): OberonSharedComponentRecord {
  return {
    key: "shared:hero",
    type: "shared",
    latestRevisionId: "rev-1",
    publishedRevisionId: "rev-1",
    publishedData: null,
    updatedAt: baseDate,
    updatedBy: "editor",
    publishedAt: baseDate,
    publishedBy: "editor",
    data: { root: { props: { title: "Hero Banner" } }, content: [], zones: {} },
    ...overrides,
  }
}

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

describe("releases helpers", { tags: ["ai"] }, () => {
  it("labels Pages, Shared components, and deleted components", () => {
    const pagesByKey = new Map([["page-1", makePage()]])
    const sharedByKey = new Map([["shared:hero", makeShared()]])

    expect(getReleaseComponentLabel("page-1", pagesByKey, sharedByKey)).toBe("/about (Page)")
    expect(getReleaseComponentLabel("shared:hero", pagesByKey, sharedByKey)).toBe(
      "Hero Banner (Shared)",
    )
    expect(getReleaseComponentLabel("missing", pagesByKey, sharedByKey)).toBe("missing (Deleted)")
  })

  it("picks the first effectively published staged Page (using staged path) for release preview href", () => {
    const pagesByKey = new Map([
      ["page-1", makePage({ key: "page-1", path: "/old" })],
      ["page-2", makePage({ key: "page-2", path: "/draft", publishedRevisionId: null })],
      ["page-3", makePage({ key: "page-3", path: "/next" })],
    ])
    const release = makeRelease({
      entries: {
        "page-1": { publication: { action: "unpublish" } },
        "page-2": { path: "/draft-renamed" },
        "page-3": { path: "/renamed", publication: { action: "publish", revisionId: "rev-2" } },
      },
    })

    expect(getReleasePreviewHref(release, pagesByKey)).toBe(
      "/cms/api/release-preview?release=rel-1&to=%2Frenamed",
    )
  })

  it("falls back to / or first published Page for Shared-only Releases, and returns null when no Pages will be published", () => {
    const sharedOnlyRelease = makeRelease({
      entries: {
        "shared:hero": { publication: { action: "publish", revisionId: "rev-2" } },
      },
    })

    const withHome = new Map([
      ["page-1", makePage({ key: "page-1", path: "/about" })],
      ["page-home", makePage({ key: "page-home", path: "/" })],
    ])
    expect(getReleasePreviewHref(sharedOnlyRelease, withHome)).toBe(
      "/cms/api/release-preview?release=rel-1&to=%2F",
    )

    const withoutHome = new Map([
      ["page-2", makePage({ key: "page-2", path: "/zebra" })],
      ["page-1", makePage({ key: "page-1", path: "/about" })],
    ])
    expect(getReleasePreviewHref(sharedOnlyRelease, withoutHome)).toBe(
      "/cms/api/release-preview?release=rel-1&to=%2Fabout",
    )

    const onlyUnpublished = new Map([
      ["page-1", makePage({ key: "page-1", path: "/draft", publishedRevisionId: null })],
    ])
    expect(getReleasePreviewHref(sharedOnlyRelease, onlyUnpublished)).toBeNull()

    const unpublishingOnlyLivePage = makeRelease({
      entries: {
        "page-1": { publication: { action: "unpublish" } },
      },
    })
    expect(
      getReleasePreviewHref(unpublishingOnlyLivePage, new Map([["page-1", makePage()]])),
    ).toBeNull()
  })

  it("parses the release preview cookie from request headers", () => {
    expect(readReleasePreviewCookie(new Headers())).toBeNull()
    expect(
      readReleasePreviewCookie(
        new Headers({ cookie: `other=1; ${RELEASE_PREVIEW_COOKIE}=rel-1; theme=dark` }),
      ),
    ).toBe("rel-1")
  })

  it("handles entering and exiting Release preview via the HTTP handler", async () => {
    const setPreview = vi.fn(async () => {})
    const handler = createReleasePreviewHandler({
      can: async () => true,
      getRelease: async ({ id }) => (id === "rel-1" ? makeRelease({ id }) : null),
      setPreview,
    })

    const enter = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1&to=/renamed"),
    )
    expect(enter.status).toBe(307)
    expect(enter.headers.get("location")).toBe("/renamed")
    expect(enter.headers.get("set-cookie")).toContain(`${RELEASE_PREVIEW_COOKIE}=rel-1`)
    expect(setPreview).toHaveBeenCalledWith("rel-1")

    const openRedirectGuard = await handler.GET!(
      new Request("http://localhost/cms/api/release-preview?release=rel-1&to=//evil.example"),
    )
    expect(openRedirectGuard.headers.get("location")).toBe("/")

    const exit = await handler.GET!(new Request("http://localhost/cms/api/release-preview?exit=1"))
    expect(exit.status).toBe(307)
    expect(exit.headers.get("location")).toBe("/cms/releases")
    expect(exit.headers.get("set-cookie")).toContain("Max-Age=0")
    expect(setPreview).toHaveBeenLastCalledWith(null)
  })
})
