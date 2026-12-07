import { describe, expect, it } from "@dev/vitest"

import type { OberonPageMeta, OberonRelease, OberonSharedComponentRecord } from "./dtd"
import {
  getReleaseComponentLabel,
  getReleasePreviewHref,
  hasIndependentPublishConflict,
} from "./releases"

const baseDate = new Date("2026-01-01T00:00:00.000Z")
const laterDate = new Date("2026-01-02T00:00:00.000Z")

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

  it("picks the first non-unpublished Page (using staged path) for release preview href", () => {
    const pagesByKey = new Map([
      ["page-1", makePage({ key: "page-1", path: "/old" })],
      ["page-2", makePage({ key: "page-2", path: "/next" })],
    ])
    const release = makeRelease({
      entries: {
        "page-1": { publication: { action: "unpublish" } },
        "page-2": { path: "/renamed", publication: { action: "publish", revisionId: "rev-2" } },
      },
    })

    expect(getReleasePreviewHref(release, pagesByKey)).toBe("/cms/preview/renamed?release=rel-1")
    expect(getReleasePreviewHref(makeRelease(), pagesByKey)).toBe("/cms/preview?release=rel-1")
  })

  it("detects independent publish conflicts when publishedAt is newer than release.updatedAt", () => {
    const page = makePage({ publishedAt: laterDate, publishedRevisionId: "rev-other" })
    const pagesByKey = new Map([["page-1", page]])
    const sharedByKey = new Map<string, OberonSharedComponentRecord>()
    const release = makeRelease({ updatedAt: baseDate })

    expect(
      hasIndependentPublishConflict(
        release,
        "page-1",
        { publication: { action: "publish", revisionId: "rev-2" } },
        pagesByKey,
        sharedByKey,
      ),
    ).toBe(true)

    expect(
      hasIndependentPublishConflict(
        release,
        "page-1",
        { publication: { action: "publish", revisionId: "rev-other" } },
        pagesByKey,
        sharedByKey,
      ),
    ).toBe(false)
  })
})
