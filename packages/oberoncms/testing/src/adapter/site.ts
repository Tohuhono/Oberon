import type { AdapterTestAPI } from "../adapter"

export function testSite(test: AdapterTestAPI) {
  test.describe("Site state", { tags: ["ai"] }, () => {
    test.beforeEach(async ({ adapter, skip }) => {
      skip(!("getSite" in adapter))
    })

    test("returns undefined before storing Site state and persists subsequent updates", async ({
      adapter,
      expect,
    }) => {
      await expect(adapter.getSite()).resolves.toBeUndefined()

      if (!("updateSite" in adapter)) {
        return
      }

      const initialSite = {
        version: 1,
        components: { Text: 1 },
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }

      await adapter.updateSite(initialSite)
      await expect(adapter.getSite()).resolves.toEqual(initialSite)

      const updatedSite = {
        version: 2,
        components: { Text: 2, Hero: 1 },
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      await adapter.updateSite(updatedSite)
      await expect(adapter.getSite()).resolves.toEqual(updatedSite)
    })
  })
}
