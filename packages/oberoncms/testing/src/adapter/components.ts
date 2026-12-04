import {
  createRevisionId,
  INITIAL_DATA,
  ResponseError,
  type OberonComponentRecord,
} from "@oberoncms/core"

import type { AdapterTestAPI } from "../adapter"

const sortByKey = <T extends { key: string }>(items: T[]) =>
  [...items].sort((a, b) => a.key.localeCompare(b.key))

const expectedMeta = (component: OberonComponentRecord) => ({
  key: component.key,
  type: component.type,
  latestRevisionId: component.latestRevisionId,
  publishedRevisionId: component.publishedRevisionId,
  updatedAt: component.updatedAt,
  updatedBy: component.updatedBy,
  publishedAt: component.publishedAt,
  publishedBy: component.publishedBy,
})

export function testComponents(test: AdapterTestAPI) {
  test.describe("Components, Revisions, Pages, and Releases", { tags: ["ai"] }, () => {
    const createdKeys: string[] = []
    const createdReleases: string[] = []

    test.beforeEach(async ({ adapter, skip }) => {
      skip(
        !(
          "createComponent" in adapter &&
          "getComponent" in adapter &&
          "getPublishedComponent" in adapter &&
          "saveRevision" in adapter &&
          "publishComponent" in adapter &&
          "unpublishComponent" in adapter &&
          "listComponents" in adapter &&
          "deleteComponent" in adapter &&
          "getPageByPath" in adapter &&
          "listPages" in adapter &&
          "renamePage" in adapter &&
          "createRelease" in adapter &&
          "publishRelease" in adapter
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
      while (createdReleases.length > 0) {
        const id = createdReleases.pop()
        if (id) {
          try {
            await adapter.deleteRelease({ id })
          } catch {
            // Published releases are immutable and cannot be deleted
          }
        }
      }
    })

    test("returns null for missing Components and Pages", async ({ adapter, expect }) => {
      await expect(adapter.getComponent({ key: "missing-component" })).resolves.toBeNull()
      await expect(adapter.getPublishedComponent({ key: "missing-component" })).resolves.toBeNull()
      await expect(adapter.getPageByPath({ path: "/missing-page" })).resolves.toBeNull()
    })

    test("creates Unpublished Page and Shared components with initial Revisions", async ({
      adapter,
      expect,
    }) => {
      const pageRev = createRevisionId()
      const sharedRev = createRevisionId()
      const pageData = {
        ...INITIAL_DATA,
        root: { props: { title: "About" } },
        content: [{ type: "Text", props: { id: "text-1", text: "Hello" } }],
      }
      const sharedData = {
        root: { props: { title: "Hero", exposures: [] } },
        content: [{ type: "Text", props: { id: "hero-1", text: "Banner" } }],
      }

      createdKeys.push("page-about", "/_shared/hero")
      const page = await adapter.createComponent({
        key: "page-about",
        type: "page",
        path: "/about",
        revisionId: pageRev,
        data: pageData,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      const shared = await adapter.createComponent({
        key: "/_shared/hero",
        type: "shared",
        revisionId: sharedRev,
        data: sharedData,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        createdBy: "admin@oberon.invalid",
      })

      expect(page.publishedRevisionId).toBeNull()
      expect(page.publishedData).toBeNull()
      expect(shared.publishedRevisionId).toBeNull()
      expect(shared.publishedData).toBeNull()

      await expect(adapter.getPageByPath({ path: "/about" })).resolves.toEqual({
        path: "/about",
        componentKey: "page-about",
      })
      await expect(adapter.getPublishedComponent({ key: "page-about" })).resolves.toBeNull()
      await expect(adapter.getPublishedComponent({ key: "/_shared/hero" })).resolves.toBeNull()
      await expect(
        adapter.getRevision({ componentKey: "page-about", revisionId: pageRev }),
      ).resolves.toMatchObject({ data: pageData })
      await expect(
        adapter.getRevision({ componentKey: "/_shared/hero", revisionId: sharedRev }),
      ).resolves.toMatchObject({ data: sharedData })
    })

    test("lists Components with optional Component type filtering", async ({ adapter, expect }) => {
      createdKeys.push("page-home-list", "page-blog-list", "/_shared/footer-list")
      const homePage = await adapter.createComponent({
        key: "page-home-list",
        type: "page",
        path: "/list-home",
        revisionId: createRevisionId(),
        data: INITIAL_DATA,
        publish: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      const blogPage = await adapter.createComponent({
        key: "page-blog-list",
        type: "page",
        path: "/list-blog",
        revisionId: createRevisionId(),
        data: INITIAL_DATA,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      const sharedFooter = await adapter.createComponent({
        key: "/_shared/footer-list",
        type: "shared",
        revisionId: createRevisionId(),
        data: INITIAL_DATA,
        createdAt: new Date("2026-01-03T00:00:00.000Z"),
        createdBy: "admin@oberon.invalid",
      })

      expect(sortByKey(await adapter.listComponents())).toEqual(
        sortByKey([expectedMeta(homePage), expectedMeta(blogPage), expectedMeta(sharedFooter)]),
      )
      expect(sortByKey(await adapter.listComponents("page"))).toEqual(
        sortByKey([expectedMeta(homePage), expectedMeta(blogPage)]),
      )
      expect(await adapter.listComponents("shared")).toEqual([expectedMeta(sharedFooter)])
    })

    test("saves Revisions, publishes, unpublishes, and preserves history on Page rename", async ({
      adapter,
      expect,
    }) => {
      const key = "page-lifecycle"
      createdKeys.push(key)
      const rev1 = createRevisionId()
      const rev2 = createRevisionId()
      const data1 = { ...INITIAL_DATA, root: { props: { title: "V1" } } }
      const data2 = { ...INITIAL_DATA, root: { props: { title: "V2" } } }

      await adapter.createComponent({
        key,
        type: "page",
        path: "/old-path",
        revisionId: rev1,
        data: data1,
        publish: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })

      // Save new revision without changing published data
      await adapter.saveRevision({
        componentKey: key,
        revisionId: rev2,
        data: data2,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })

      const publishedBefore = await adapter.getPublishedComponent({ key })
      expect(publishedBefore?.publishedRevisionId).toBe(rev1)
      expect(publishedBefore?.publishedData).toEqual(data1)

      // Publish rev2
      const publishedAfter = await adapter.publishComponent({
        key,
        revisionId: rev2,
        publishedAt: new Date("2026-01-03T00:00:00.000Z"),
        publishedBy: "admin@oberon.invalid",
      })
      expect(publishedAfter.publishedRevisionId).toBe(rev2)
      expect(publishedAfter.publishedData).toEqual(data2)

      // Rename page path without losing revision history
      await adapter.renamePage({ oldPath: "/old-path", newPath: "/new-path" })
      await expect(adapter.getPageByPath({ path: "/old-path" })).resolves.toBeNull()
      await expect(adapter.getPageByPath({ path: "/new-path" })).resolves.toEqual({
        path: "/new-path",
        componentKey: key,
      })

      const revisions = await adapter.listRevisions({ componentKey: key })
      expect(revisions.map((r) => r.revisionId)).toEqual([rev2, rev1])

      // Unpublish clears published state while preserving history
      await adapter.unpublishComponent({
        key,
        updatedAt: new Date("2026-01-04T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      })
      await expect(adapter.getPublishedComponent({ key })).resolves.toBeNull()
      await expect(adapter.listRevisions({ componentKey: key })).resolves.toHaveLength(2)
    })

    test("publishes Releases atomically and fails loudly on path collisions without partial updates", async ({
      adapter,
      expect,
    }) => {
      const pageA = "page-rel-a"
      const pageB = "page-rel-b"
      const sharedKey = "/_shared/rel-shared"
      createdKeys.push(pageA, pageB, sharedKey)

      const revA1 = createRevisionId()
      const revB1 = createRevisionId()
      const revS1 = createRevisionId()

      await adapter.createComponent({
        key: pageA,
        type: "page",
        path: "/rel-a",
        revisionId: revA1,
        data: { ...INITIAL_DATA, root: { props: { title: "A1" } } },
        publish: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      await adapter.createComponent({
        key: pageB,
        type: "page",
        path: "/rel-b",
        revisionId: revB1,
        data: { ...INITIAL_DATA, root: { props: { title: "B1" } } },
        publish: true,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      await adapter.createComponent({
        key: sharedKey,
        type: "shared",
        revisionId: revS1,
        data: { ...INITIAL_DATA, root: { props: { title: "S1", exposures: [] } } },
        publish: false,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })

      // Conflicting release: renames pageA -> /rel-b (already occupied by pageB) AND publishes sharedKey
      const conflictingId = createRevisionId()
      createdReleases.push(conflictingId)
      await adapter.createRelease({
        id: conflictingId,
        title: "Conflicting release",
        status: "open",
        previewSecret: "secret-1",
        entries: {
          [sharedKey]: { publication: { action: "publish", revisionId: revS1 } },
          [pageA]: { path: "/rel-b" },
        },
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
        publishedAt: null,
        publishedBy: null,
      })

      await expect(
        adapter.publishRelease({
          id: conflictingId,
          publishedAt: new Date("2026-01-03T00:00:00.000Z"),
          publishedBy: "admin@oberon.invalid",
        }),
      ).rejects.toThrow(ResponseError)

      // Zero partial updates: sharedKey must still be unpublished, pageA still at /rel-a, release still open
      await expect(adapter.getPublishedComponent({ key: sharedKey })).resolves.toBeNull()
      await expect(adapter.getPageByPath({ path: "/rel-a" })).resolves.toEqual({
        path: "/rel-a",
        componentKey: pageA,
      })
      await expect(adapter.getRelease({ id: conflictingId })).resolves.toMatchObject({
        status: "open",
        previewSecret: "secret-1",
      })

      // Now update release to valid rename (/rel-a -> /rel-a-moved), unpublish pageB, publish sharedKey, plus deleted component entry
      await adapter.updateRelease({
        id: conflictingId,
        entries: {
          [sharedKey]: { publication: { action: "publish", revisionId: revS1 } },
          [pageA]: { path: "/rel-a-moved" },
          [pageB]: { publication: { action: "unpublish" } },
          "deleted-component": { publication: { action: "unpublish" } },
        },
        updatedAt: new Date("2026-01-04T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      })

      const result = await adapter.publishRelease({
        id: conflictingId,
        publishedAt: new Date("2026-01-05T00:00:00.000Z"),
        publishedBy: "admin@oberon.invalid",
      })

      expect(result.release.status).toBe("published")
      expect(result.release.previewSecret).toBeNull()
      expect(result.renamedPages).toEqual([
        { componentKey: pageA, oldPath: "/rel-a", newPath: "/rel-a-moved" },
      ])
      await expect(adapter.getPublishedComponent({ key: sharedKey })).resolves.toMatchObject({
        publishedRevisionId: revS1,
      })
      await expect(adapter.getPublishedComponent({ key: pageB })).resolves.toBeNull()
      await expect(adapter.getPageByPath({ path: "/rel-a-moved" })).resolves.toEqual({
        path: "/rel-a-moved",
        componentKey: pageA,
      })

      // Published release is immutable
      await expect(
        adapter.updateRelease({
          id: conflictingId,
          title: "Cannot edit",
          updatedAt: new Date("2026-01-06T00:00:00.000Z"),
          updatedBy: "admin@oberon.invalid",
        }),
      ).rejects.toThrow(ResponseError)
    })

    test("deletes Components along with Pages and Revisions", async ({ adapter, expect }) => {
      const deletable = "page-deletable"
      const remaining = "/_shared/remaining"
      createdKeys.push(deletable, remaining)

      await adapter.createComponent({
        key: deletable,
        type: "page",
        path: "/deletable",
        revisionId: createRevisionId(),
        data: INITIAL_DATA,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        createdBy: "editor@oberon.invalid",
      })
      const kept = await adapter.createComponent({
        key: remaining,
        type: "shared",
        revisionId: createRevisionId(),
        data: INITIAL_DATA,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        createdBy: "admin@oberon.invalid",
      })

      await adapter.deleteComponent({ key: deletable })

      await expect(adapter.getComponent({ key: deletable })).resolves.toBeNull()
      await expect(adapter.getPageByPath({ path: "/deletable" })).resolves.toBeNull()
      await expect(adapter.listRevisions({ componentKey: deletable })).resolves.toEqual([])
      await expect(adapter.listComponents()).resolves.toEqual([expectedMeta(kept)])
    })
  })
}
