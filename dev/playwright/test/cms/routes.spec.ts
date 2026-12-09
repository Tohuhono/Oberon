import { expect, test } from "@dev/playwright/helpers/fixtures"

test.describe("CMS Routes", { tag: "@cms" }, () => {
  test("navigates CMS routes and returns 404 for unknown or missing routes", async ({ cms }) => {
    await cms.goto("/cms")
    await expect(cms).toHaveURL(/\/cms\/pages$/u)
    await expect(cms.getByRole("link", { name: "Manage Pages" })).toBeVisible()

    await cms.goto("/cms/site")
    await expect(cms.getByRole("link", { name: "Oberon CMS" })).toBeVisible()

    await cms.goto("/cms/images")
    await expect(cms.getByRole("link", { name: "Manage Images" })).toBeVisible()

    await cms.goto("/cms/users")
    await expect(cms.getByRole("link", { name: "Manage Users" })).toBeVisible()

    await cms.goto("/cms/edit")
    await expect(cms.getByRole("link", { name: "OberonCMS - Welcome" })).toBeVisible()

    for (const missingRoute of [
      "/cms/unknown-route",
      "/cms/edit/missing-component-route",
      "/cms/preview/missing-component-route",
    ]) {
      const response = await cms.goto(missingRoute)
      expect(response?.status()).toBe(404)
      await expect(cms.getByText(/404 - page not found/iu)).toBeVisible()
    }
  })

  test("redirects unauthenticated edit navigation to login with callbackUrl", async ({ page }) => {
    await page.goto("/cms/edit/_shared/hero")
    await expect
      .poll(() => {
        const url = new URL(page.url())
        return { pathname: url.pathname, callbackUrl: url.searchParams.get("callbackUrl") }
      })
      .toEqual({ pathname: "/cms/login", callbackUrl: "/cms/edit/_shared/hero" })
  })
})
