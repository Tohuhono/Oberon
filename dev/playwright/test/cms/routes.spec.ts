import { expect, test } from "@dev/playwright/helpers/fixtures"

test.describe("CMS Routes", { tag: "@cms" }, () => {
  test("redirects /cms to /cms/pages", async ({ cms }) => {
    await cms.goto("/cms")
    await expect(cms).toHaveURL(/\/cms\/pages$/u)
  })

  test("loads /cms/site", async ({ cms }) => {
    await cms.goto("/cms/site")
    await expect(cms.getByRole("link", { name: "Oberon CMS" })).toBeVisible()
  })

  test("loads /cms/pages", async ({ cms }) => {
    await cms.goto("/cms/pages")
    await expect(cms.getByRole("link", { name: "Manage Pages" })).toBeVisible()
  })

  test("loads /cms/images", async ({ cms }) => {
    await cms.goto("/cms/images")
    await expect(cms.getByRole("link", { name: "Manage Images" })).toBeVisible()
  })

  test("loads /cms/users", async ({ cms }) => {
    await cms.goto("/cms/users")
    await expect(cms.getByRole("link", { name: "Manage Users" })).toBeVisible()
  })

  test("loads /cms/edit", async ({ cms }) => {
    await cms.goto("/cms/edit")
    await expect(cms.getByRole("link", { name: "OberonCMS - Welcome" })).toBeVisible()
  })

  test("shows 404 for unknown cms route", async ({ cms }) => {
    const response = await cms.goto("/cms/unknown-route")
    expect(response?.status()).toBe(404)
    await expect(cms.getByText(/404 - page not found/iu)).toBeVisible()
  })

  test("shows 404 for missing public page", async ({ page }) => {
    const response = await page.goto("/missing-public-page-route")
    expect(response?.status()).toBe(404)
    await expect(page.getByText(/404 - page not found/iu)).toBeVisible()
  })

  test("shows 404 for missing edit and preview components", async ({ cms }) => {
    const editResponse = await cms.goto("/cms/edit/missing-component-route")
    expect(editResponse?.status()).toBe(404)
    await expect(cms.getByText(/404 - page not found/iu)).toBeVisible()

    const previewResponse = await cms.goto("/cms/preview/missing-component-route")
    expect(previewResponse?.status()).toBe(404)
    await expect(cms.getByText(/404 - page not found/iu)).toBeVisible()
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
