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

const pageComponent: OberonComponentRecord = {
  key: "page-guides-start",
  type: "page",
  latestRevisionId: revId,
  publishedRevisionId: revId,
  publishedData: INITIAL_DATA,
  updatedAt: now,
  updatedBy: "editor@example.test",
  publishedAt: now,
  publishedBy: "editor@example.test",
}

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
  it("throws ResponseError when logged in without pages write permission for edit or preview", async () => {
    const can = vi.fn(async ({ action, permission }) => action === "site" || permission === "read")
    const adapter = fromPartial<OberonAdapter>({ can })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "_shared", "hero"], searchParams: {} }),
    ).rejects.toThrow(ResponseError)

    await expect(
      getOberonClientContext({ adapter, path: ["preview", "guides", "start"], searchParams: {} }),
    ).rejects.toThrow(ResponseError)

    expect(can).toHaveBeenCalledWith({ action: "pages", permission: "write" })
  })

  it("loads Page and Shared component in edit with published-only shared library", async () => {
    const adapter = fromPartial<OberonAdapter>({
      can: async () => true,
      getPageByPath: async ({ path }: { path: string }) =>
        path === "/guides/start" ? { path, componentKey: pageComponent.key } : null,
      getComponent: async ({ key }: { key: string }) =>
        key === pageComponent.key
          ? pageComponent
          : key === sharedComponent.key
            ? sharedComponent
            : null,
      getPublishedComponent: async () => null,
      getRevision: async ({ componentKey }: { componentKey: string }) => makeRevision(componentKey),
      listRevisions: async ({ componentKey }: { componentKey: string }) => [
        { componentKey, revisionId: revId, createdAt: now, createdBy: "editor@example.test" },
      ],
      listComponents: async () => [sharedComponent],
    })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "guides", "start"], searchParams: {} }),
    ).resolves.toMatchObject({
      action: "edit",
      slug: "/guides/start",
      data: { ...pageComponent, data: INITIAL_DATA, revisionId: revId, path: "/guides/start" },
      sharedComponents: {},
      returnTo: null,
    })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "_shared", "hero"], searchParams: {} }),
    ).resolves.toMatchObject({
      action: "edit",
      slug: "/_shared/hero",
      data: { ...sharedComponent, data: INITIAL_DATA, revisionId: revId },
      sharedComponents: {},
      returnTo: null,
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
