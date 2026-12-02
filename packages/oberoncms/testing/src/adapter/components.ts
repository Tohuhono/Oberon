import { INITIAL_DATA, ResponseError, type OberonComponentRecord } from "@oberoncms/core"

import type { AdapterTestAPI } from "../adapter"

const sortByKey = <T extends { key: string }>(items: T[]) =>
  [...items].sort((a, b) => a.key.localeCompare(b.key))

const expectedMeta = (component: OberonComponentRecord) => ({
  key: component.key,
  type: component.type,
  updatedAt: component.updatedAt,
  updatedBy: component.updatedBy,
})

export function testComponents(test: AdapterTestAPI) {
  test.describe("Components", { tags: ["ai"] }, () => {
    const createdKeys: string[] = []

    test.beforeEach(async ({ adapter, skip }) => {
      skip(
        !(
          "addComponent" in adapter &&
          "getComponent" in adapter &&
          "updateComponent" in adapter &&
          "listComponents" in adapter &&
          "deleteComponent" in adapter
        ),
      )
    })

    test.afterEach(async ({ adapter }) => {
      while (createdKeys.length > 0) {
        const key = createdKeys.pop()
        if (key) {
          await adapter.deleteComponent({ key })
        }
      }
    })

    test("returns null for missing Components", async ({ adapter, expect }) => {
      await expect(adapter.getComponent({ key: "/missing-component" })).resolves.toBeNull()
    })

    test("adds and reads Page and Shared components", async ({ adapter, expect }) => {
      const page: OberonComponentRecord = {
        key: "/about",
        type: "page",
        data: {
          ...INITIAL_DATA,
          root: { props: { title: "About" } },
          content: [{ type: "Text", props: { id: "text-1", text: "Hello" } }],
        },
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const shared: OberonComponentRecord = {
        key: "/_shared/hero",
        type: "shared",
        data: {
          root: { props: { title: "Hero", exposures: [] } },
          content: [{ type: "Text", props: { id: "hero-1", text: "Banner" } }],
        },
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(page.key, shared.key)
      await adapter.addComponent(page)
      await adapter.addComponent(shared)

      await expect(adapter.getComponent({ key: page.key })).resolves.toEqual(page)
      await expect(adapter.getComponent({ key: shared.key })).resolves.toEqual(shared)
    })

    test("lists Components with optional Component type filtering", async ({ adapter, expect }) => {
      const homePage: OberonComponentRecord = {
        key: "/",
        type: "page",
        data: INITIAL_DATA,
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const blogPage: OberonComponentRecord = {
        key: "/blog",
        type: "page",
        data: INITIAL_DATA,
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const sharedFooter: OberonComponentRecord = {
        key: "/_shared/footer",
        type: "shared",
        data: INITIAL_DATA,
        updatedAt: new Date("2026-01-03T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(homePage.key, blogPage.key, sharedFooter.key)
      await adapter.addComponent(homePage)
      await adapter.addComponent(blogPage)
      await adapter.addComponent(sharedFooter)

      expect(sortByKey(await adapter.listComponents())).toEqual(
        sortByKey([expectedMeta(homePage), expectedMeta(blogPage), expectedMeta(sharedFooter)]),
      )
      expect(sortByKey(await adapter.listComponents("page"))).toEqual(
        sortByKey([expectedMeta(homePage), expectedMeta(blogPage)]),
      )
      expect(await adapter.listComponents("shared")).toEqual([expectedMeta(sharedFooter)])
    })

    test("updates existing Components and inserts missing Components on update", async ({
      adapter,
      expect,
    }) => {
      const initialPage: OberonComponentRecord = {
        key: "/updatable",
        type: "page",
        data: {
          ...INITIAL_DATA,
          root: { props: { title: "Before" } },
        },
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const updatedPage: OberonComponentRecord = {
        key: "/updatable",
        type: "page",
        data: {
          ...INITIAL_DATA,
          root: { props: { title: "After" } },
        },
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }
      const upsertedShared: OberonComponentRecord = {
        key: "/_shared/upserted",
        type: "shared",
        data: {
          root: { props: { title: "Upserted", exposures: [] } },
          content: [],
        },
        updatedAt: new Date("2026-01-03T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(initialPage.key, upsertedShared.key)
      await adapter.addComponent(initialPage)
      await adapter.updateComponent(updatedPage)
      await adapter.updateComponent(upsertedShared)

      await expect(adapter.getComponent({ key: initialPage.key })).resolves.toEqual(updatedPage)
      await expect(adapter.getComponent({ key: upsertedShared.key })).resolves.toEqual(
        upsertedShared,
      )
    })

    test("rejects Component type mismatch on update without modifying the existing record", async ({
      adapter,
      expect,
    }) => {
      const page: OberonComponentRecord = {
        key: "/type-locked",
        type: "page",
        data: {
          ...INITIAL_DATA,
          root: { props: { title: "Original" } },
        },
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }

      createdKeys.push(page.key)
      await adapter.addComponent(page)

      await expect(
        adapter.updateComponent({
          key: page.key,
          type: "shared",
          data: {
            ...INITIAL_DATA,
            root: { props: { title: "Conflicting" } },
          },
          updatedAt: new Date("2026-01-02T00:00:00.000Z"),
          updatedBy: "admin@oberon.invalid",
        }),
      ).rejects.toThrow(ResponseError)

      await expect(adapter.getComponent({ key: page.key })).resolves.toEqual(page)
    })

    test("deletes Components", async ({ adapter, expect }) => {
      const deletable: OberonComponentRecord = {
        key: "/deletable",
        type: "page",
        data: INITIAL_DATA,
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const remaining: OberonComponentRecord = {
        key: "/_shared/remaining",
        type: "shared",
        data: INITIAL_DATA,
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(deletable.key, remaining.key)
      await adapter.addComponent(deletable)
      await adapter.addComponent(remaining)

      await adapter.deleteComponent({ key: deletable.key })

      await expect(adapter.getComponent({ key: deletable.key })).resolves.toBeNull()
      await expect(adapter.listComponents()).resolves.toEqual([
        {
          key: remaining.key,
          type: remaining.type,
          updatedAt: remaining.updatedAt,
          updatedBy: remaining.updatedBy,
        },
      ])
    })
  })
}
