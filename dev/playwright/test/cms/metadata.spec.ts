import { expect, test } from "@dev/playwright/helpers/fixtures"

import { createCmsClient } from "../../../../packages/oberoncms/core/src/lib/rpc-client"

test(
  "stores Image metadata and completes an up-to-date Site migration",
  { tag: "@cms" },
  async ({ cms, testKey, baseURL }) => {
    const client = createCmsClient(new URL("/cms/api/rpc", baseURL).href, async (request) => {
      const response = await cms.request.fetch(request.url, {
        method: request.method,
        headers: Object.fromEntries(request.headers),
        data: Buffer.from(await request.arrayBuffer()),
      })
      return new Response(await response.text(), {
        status: response.status(),
        headers: response.headers(),
      })
    })
    const alt = "A croissant 🍞 " + testKey
    const image = await client.images.add({
      key: testKey,
      alt,
      size: 100,
      width: 50,
      height: 2,
      url: "/example.png",
      updatedAt: new Date(),
      updatedBy: "unknown",
    })
    try {
      expect(image.updatedAt).toBeInstanceOf(Date)
      await cms.goto("/cms/images")
      await expect(cms.getByText(alt, { exact: true })).toBeVisible()
      await cms.reload()
      await expect(cms.getByText(alt, { exact: true })).toBeVisible()
      await cms.getByRole("button", { name: "Delete " + alt, exact: true }).click()
      await expect(cms.getByText(alt, { exact: true })).toBeHidden()
      await expect(client.images.list()).resolves.not.toContainEqual(
        expect.objectContaining({ key: testKey }),
      )
    } finally {
      if ((await client.images.list()).some((entry) => entry.key === testKey))
        await client.images.delete({ key: testKey })
    }
    await cms.goto("/cms/site")
    await expect(cms.getByText("No pending migrations")).toBeVisible()
    const results = []
    for await (const result of await client.site.migrate()) results.push(result)
    expect(results).toEqual([{ type: "summary", success: [], error: [], total: 0 }])
  },
)
