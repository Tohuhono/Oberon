import type { AdapterTestAPI } from "../adapter"

export function testImages(test: AdapterTestAPI) {
  test.describe("Images", { tags: ["ai"] }, () => {
    const createdKeys: string[] = []

    test.beforeEach(async ({ adapter, skip }) => {
      skip(!("addImage" in adapter && "getAllImages" in adapter && "deleteImage" in adapter))
    })

    test.afterEach(async ({ adapter }) => {
      while (createdKeys.length > 0) {
        const key = createdKeys.pop()
        if (key) {
          await adapter.deleteImage({ key })
        }
      }
    })

    test("returns an empty list before Images are added", async ({ adapter, expect }) => {
      await expect(adapter.getAllImages()).resolves.toEqual([])
    })

    test("adds and lists Images", async ({ adapter, expect }) => {
      const firstImage = {
        key: "hero.png",
        url: "https://images.oberon.invalid/hero.png",
        alt: "Hero banner",
        size: 12345,
        width: 1200,
        height: 630,
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const secondImage = {
        key: "logo.svg",
        url: "https://images.oberon.invalid/logo.svg",
        alt: "Site logo",
        size: 2048,
        width: 240,
        height: 80,
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(firstImage.key, secondImage.key)
      await adapter.addImage(firstImage)
      await adapter.addImage(secondImage)

      const images = await adapter.getAllImages()
      expect([...images].sort((a, b) => a.key.localeCompare(b.key))).toEqual([
        firstImage,
        secondImage,
      ])
    })

    test("deletes Images", async ({ adapter, expect }) => {
      const firstImage = {
        key: "delete-me.png",
        url: "https://images.oberon.invalid/delete-me.png",
        alt: "Delete me",
        size: 1024,
        width: 400,
        height: 300,
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedBy: "editor@oberon.invalid",
      }
      const secondImage = {
        key: "keep-me.png",
        url: "https://images.oberon.invalid/keep-me.png",
        alt: "Keep me",
        size: 2048,
        width: 800,
        height: 600,
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        updatedBy: "admin@oberon.invalid",
      }

      createdKeys.push(firstImage.key, secondImage.key)
      await adapter.addImage(firstImage)
      await adapter.addImage(secondImage)

      await adapter.deleteImage({ key: firstImage.key })

      await expect(adapter.getAllImages()).resolves.toEqual([secondImage])
    })
  })
}
