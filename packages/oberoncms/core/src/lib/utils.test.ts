import { describe, expect, it } from "@dev/vitest"

import { componentTag, createTimeOrderedId, pathTag } from "../index"
import { previewUrl } from "./utils"

describe("componentTag and pathTag", { tags: ["ai", "issue-381"] }, () => {
  it.each([
    ["/", "oberon-component-8a5edab282632443219e051e4ade2d1d5bbc671c781051bf1437897cbdfea0f1"],
    ["/about", "oberon-component-979bddc4a8caafdda41370de2a2e0781a1af2f53c9f36fb804df9af860a53cf5"],
    [
      "/café,news",
      "oberon-component-3ea98e632d46730e502a4890242d641273b7b1cbf958d7df10add4ff950eaaf7",
    ],
  ])("returns a stable cache tag for %s", async (key, expected) => {
    await expect(componentTag(key)).resolves.toBe(expected)
    await expect(componentTag(key)).resolves.toBe(expected)
  })

  it("returns distinct stable pathTag values", async () => {
    const tag1 = await pathTag("/about")
    const tag2 = await pathTag("/about")
    const compTag = await componentTag("/about")
    expect(tag1).toBe(tag2)
    expect(tag1).toMatch(/^oberon-path-[0-9a-f]{64}$/u)
    expect(tag1).not.toBe(compTag)
  })

  it("generates strictly monotonic time-ordered IDs", () => {
    const ids = Array.from({ length: 20 }, () => createTimeOrderedId())
    const sorted = [...ids].sort()
    expect(ids).toEqual(sorted)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("builds preview URLs for root, nested paths, revisions, and releases", () => {
    expect(previewUrl({ path: "/" })).toBe("/cms/preview")
    expect(previewUrl({ path: "/about" })).toBe("/cms/preview/about")
    expect(previewUrl({ path: "/about", revisionId: "rev-1" })).toBe(
      "/cms/preview/about?revision=rev-1",
    )
    expect(previewUrl({ path: "/", releaseId: "rel 1" })).toBe("/cms/preview?release=rel+1")
    expect(previewUrl({ releaseId: "rel-2" })).toBe("/cms/preview?release=rel-2")
  })
})
