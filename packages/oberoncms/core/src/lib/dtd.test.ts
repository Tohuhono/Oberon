import { describe, expect, it } from "@dev/vitest"

import { AddComponentSchema } from "./dtd"

describe("Component input schemas", { tags: ["ai", "feature-shared-components"] }, () => {
  const data = { content: [], root: { props: { title: "Article", exposures: [] } } }

  it("enforces key namespaces and requires data for Shared components", () => {
    expect(AddComponentSchema.parse({ path: "/articles/first-article", type: "page" })).toEqual({
      path: "/articles/first-article",
      type: "page",
    })
    expect(
      AddComponentSchema.parse({ path: "/articles/first-article", type: "page", data }),
    ).toEqual({
      path: "/articles/first-article",
      type: "page",
      data,
    })
    expect(AddComponentSchema.safeParse({ path: "Article", type: "page", data }).success).toBe(
      false,
    )
    expect(AddComponentSchema.safeParse({ path: "/_shared", type: "page", data }).success).toBe(
      false,
    )
    expect(
      AddComponentSchema.safeParse({ path: "/_shared/article", type: "page", data }).success,
    ).toBe(false)

    expect(AddComponentSchema.parse({ key: "/_shared/article-1", type: "shared", data })).toEqual({
      key: "/_shared/article-1",
      type: "shared",
      data,
    })
    expect(AddComponentSchema.safeParse({ key: "article", type: "shared", data }).success).toBe(
      false,
    )
    expect(
      AddComponentSchema.safeParse({ key: "/_shared/nested/id", type: "shared", data }).success,
    ).toBe(false)
    expect(
      AddComponentSchema.safeParse({ key: "/_shared/article-1", type: "shared" }).success,
    ).toBe(false)
  })
})
