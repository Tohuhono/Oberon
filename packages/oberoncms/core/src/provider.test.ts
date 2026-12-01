import { describe, expect, fromPartial, it, vi } from "@dev/vitest"

import {
  INITIAL_DATA,
  ResponseError,
  type OberonAdapter,
  type OberonComponentRecord,
  type OberonServerActions,
} from "./lib/dtd"
import { getOberonClientContext, OberonProvider } from "./provider"

const pageComponent: OberonComponentRecord = {
  key: "/guides/start",
  type: "page",
  data: INITIAL_DATA,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  updatedBy: "editor@example.test",
}

const sharedComponent: OberonComponentRecord = {
  key: "/_shared/hero",
  type: "shared",
  data: INITIAL_DATA,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  updatedBy: "editor@example.test",
}

describe("server routing surfaces", { tags: ["ai", "feature-remove-nextjs-from-core"] }, () => {
  it("redirects through the adapter when no CMS action is provided", async () => {
    const redirect = vi.fn(({ href }: { href: string }): never => {
      throw new Error(`redirect:${href}`)
    })

    await expect(
      OberonProvider({
        children: null,
        adapter: fromPartial<OberonAdapter>({ redirect }),
        actions: fromPartial<OberonServerActions>({}),
        path: [],
        searchParams: {},
      }),
    ).rejects.toThrow("redirect:/cms/pages")

    expect(redirect).toHaveBeenCalledWith({ href: "/cms/pages" })
  })

  it("not-founds through the adapter when the CMS action is unknown", async () => {
    const notFound = vi.fn((): never => {
      throw new Error("not-found")
    })

    await expect(
      OberonProvider({
        children: null,
        adapter: fromPartial<OberonAdapter>({ notFound }),
        actions: fromPartial<OberonServerActions>({}),
        path: ["unknown"],
        searchParams: {},
      }),
    ).rejects.toThrow("not-found")

    expect(notFound).toHaveBeenCalledOnce()
  })

  it("redirects to login when unauthenticated for edit", async () => {
    const redirect = vi.fn(({ href }: { href: string }): never => {
      throw new Error(`redirect:${href}`)
    })
    const adapter = fromPartial<OberonAdapter>({
      can: async () => false,
      redirect,
    })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "_shared", "hero"], searchParams: {} }),
    ).rejects.toThrow("redirect:/cms/login?callbackUrl=/cms/edit/_shared/hero")
  })

  it("throws ResponseError when logged in without pages write permission for edit", async () => {
    const can = vi.fn(async ({ action, permission }) => action === "site" || permission === "read")
    const adapter = fromPartial<OberonAdapter>({ can })

    await expect(
      getOberonClientContext({ adapter, path: ["edit", "_shared", "hero"], searchParams: {} }),
    ).rejects.toThrow(ResponseError)

    expect(can).toHaveBeenCalledWith({ action: "pages", permission: "write" })
  })

  it.each(["edit", "preview"] as const)(
    "calls notFound when %s cannot find the component",
    async (action) => {
      const notFound = vi.fn((): never => {
        throw new Error("not-found")
      })
      const adapter = fromPartial<OberonAdapter>({
        can: async () => true,
        getComponent: async () => null,
        notFound,
      })

      await expect(
        getOberonClientContext({ adapter, path: [action, "missing"], searchParams: {} }),
      ).rejects.toThrow("not-found")

      expect(notFound).toHaveBeenCalledOnce()
    },
  )

  it.each([
    [pageComponent, ["edit", "guides", "start"]],
    [sharedComponent, ["edit", "_shared", "hero"]],
  ])("loads %o in edit", async (component, path) => {
    const adapter = fromPartial<OberonAdapter>({
      can: async () => true,
      getComponent: async ({ key }: { key: string }) => (key === component.key ? component : null),
      listComponents: async () => [],
    })

    await expect(getOberonClientContext({ adapter, path, searchParams: {} })).resolves.toEqual({
      action: "edit",
      slug: component.key,
      data: component,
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
      listComponents: async () => [],
    })
    await expect(
      getOberonClientContext({
        adapter,
        path: ["edit", "_shared", "hero"],
        searchParams: { returnTo },
      }),
    ).resolves.toMatchObject({ action: "edit", data: sharedComponent, returnTo: expected })
  })
})
