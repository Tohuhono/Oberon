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
  it("throws ResponseError when logged in without component permission for edit or preview", async () => {
    const can = vi.fn(async () => false)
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
    expect(can).toHaveBeenCalledWith({ action: "components", permission: "read" })
  })

  it("shows Releases without loading Component drafts for a Release reader", async () => {
    const adapter = fromPartial<OberonAdapter>({
      can: async ({ action, permission = "read" }: Parameters<OberonAdapter["can"]>[0]) =>
        action === "releases" && permission === "read",
      listReleases: async () => [],
    })
    await expect(
      getOberonClientContext({ adapter, path: ["releases"], searchParams: {} }),
    ).resolves.toMatchObject({
      data: { releases: [], pages: [], sharedComponents: [] },
    })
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
