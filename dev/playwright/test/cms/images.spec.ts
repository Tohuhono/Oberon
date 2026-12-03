import { expect, test } from "@dev/playwright/helpers/fixtures"

test.describe("CMS Site Actions", { tag: "@cms" }, () => {
  test("shows no pending migrations on site page", async ({ cms }) => {
    await cms.goto("/cms/site")

    await expect(cms.getByText("No pending migrations")).toBeVisible()
  })
})
