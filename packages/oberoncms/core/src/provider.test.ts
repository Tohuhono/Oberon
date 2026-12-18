import { describe, expect, fromPartial, it, vi } from "@dev/vitest"

import {
  INITIAL_DATA,
  ResponseError,
  type OberonAdapter,
  type OberonComponentRecord,
  type OberonRevision,
} from "./lib/dtd"
import { getOberonClientContext } from "./provider"

const revId = "01900000-0000-7000-8000-000000000001"
const now = new Date("2026-01-01T00:00:00Z")

const sharedComponent: OberonComponentRecord = {
  key: "/_shared/hero",
  type: "shared",
  latestRevisionId: revId,
  publishedRevisionId: null,
  publishedData: null,
  updatedAt: now,
  updatedBy: "editor@example.test",
  publishedAt: null,
  publishedBy: null,
}

const makeRevision = (componentKey: string): OberonRevision => ({
  componentKey,
  revisionId: revId,
  data: INITIAL_DATA,
  createdAt: now,
  createdBy: "editor@example.test",
})

describe("server routing surfaces", { tags: ["ai", "feature-remove-nextjs-from-core"] }, () => {
  it("redirects to login before checking the CMS route permission", async () => {
    const can = vi.fn(async ({ action }: Parameters<OberonAdapter["can"]>[0]) => action !== "site")
    const redirect = vi.fn(() => {
      throw new Error("redirect")
    })
    const adapter = fromPartial<OberonAdapter>({ can, redirect })
    await expect(
      getOberonClientContext({ adapter, path: ["edit", "guides", "start"], searchParams: {} }),
    ).rejects.toThrow("redirect")
    expect(redirect).toHaveBeenCalledWith({ href: "/cms/login?callbackUrl=/cms/edit/guides/start" })
    expect(can).toHaveBeenCalledTimes(1)
  })

  it("throws ResponseError when logged in without component permission for edit or preview", async () => {
    const can = vi.fn(
      async ({ action, permission }: Parameters<OberonAdapter["can"]>[0]) =>
        action === "site" || permission === "read",
    )
    const adapter = fromPartial<OberonAdapter>({
      can,
      getCurrentUser: async () => ({ id: "1", email: "user@example.com", role: "user" }),
    })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "_shared", "hero"], searchParams: {} }),
    ).rejects.toThrow(ResponseError)

    await expect(
      getOberonClientContext({ adapter, path: ["preview", "guides", "start"], searchParams: {} }),
    ).rejects.toThrow(ResponseError)

    expect(can).toHaveBeenCalledWith({ action: "components", permission: "write" })
    expect(can).toHaveBeenLastCalledWith({ action: "components", permission: "write" })
  })

  it.each([
    ["edit", "releases"],
    ["releases", "components"],
  ])("rejects the %s route without %s read permission", async (route, action) => {
    const error = new ResponseError("You do not have permission to perform this action")
    const will = vi.fn(async () => {
      throw error
    })
    const adapter = fromPartial<OberonAdapter>({ can: async () => true, will })
    await expect(getOberonClientContext({ adapter, path: [route], searchParams: {} })).rejects.toBe(
      error,
    )
    expect(will).toHaveBeenCalledWith({ action, permission: "read" })
  })

  it.each([
    ["/cms/edit/", "/cms/edit/"],
    ["/cms/edit/guides/start", "/cms/edit/guides/start"],
    ["https://example.test/cms/edit/", null],
    ["/cms/edit/%2e%2e/pages", null],
    ["/cms/edit/../pages", null],
  ])("checks a Shared component return path of %s", async (returnTo, expected) => {
    const adapter = fromPartial<OberonAdapter>({
      can: async () => true,
      will: async () => {},
      getComponent: async () => sharedComponent,
      getRevision: async ({ componentKey }: { componentKey: string }) => makeRevision(componentKey),
      listRevisions: async () => [],
      listComponents: async () => [],
      listReleases: async () => [],
    })
    await expect(
      getOberonClientContext({
        adapter,
        path: ["edit", "_shared", "hero"],
        searchParams: { returnTo },
      }),
    ).resolves.toMatchObject({
      action: "edit",
      data: { ...sharedComponent, data: INITIAL_DATA, revisionId: revId },
      returnTo: expected,
    })
  })
})
