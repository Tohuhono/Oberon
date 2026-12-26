import { completeUiLoginWithOtp } from "@dev/playwright/helpers/bootstrap"
import { expect, expectCmsPagePersisted, test as base } from "@dev/playwright/helpers/fixtures"
import { type Page } from "@playwright/test"

async function addUser(page: Page, email: string) {
  await page.goto("/cms/users")
  await page.getByLabel("User email").fill(email)
  await page.getByRole("button", { name: "Add User" }).click()
  await expect(page.getByRole("combobox", { name: `Role ${email}` })).toBeEnabled()
}

async function deleteUserByEmail(page: Page, email: string) {
  await page.goto("/cms/users")
  await expect(page.getByLabel("User email")).toBeEditable()
  await expect(page.getByRole("status").filter({ hasText: "Loading..." })).toHaveCount(0)
  const deleteButton = page.getByRole("button", { name: `Delete ${email}` })
  const count = await deleteButton.count()

  if (count === 0) {
    return
  }

  await expect(deleteButton).toBeEnabled()
  await deleteButton.click()
  await expect(page.getByRole("button", { name: `Delete ${email}` })).toHaveCount(0)
}

async function deletePageIfPresent(page: Page, key: string) {
  await page.goto("/cms/pages")
  await expect(page.getByLabel("Page path", { exact: true })).toBeEditable()
  await expect(page.getByRole("status").filter({ hasText: "Loading..." })).toHaveCount(0)
  const deleteButton = page.getByRole("button", { name: `Delete ${key}`, exact: true })
  if ((await deleteButton.count()) === 0) {
    return
  }
  await expect(deleteButton).toBeEnabled()
  await deleteButton.click()
  await page
    .getByRole("dialog", { name: "Delete Page?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click()
  await expect(page.getByRole("button", { name: key, exact: true })).toHaveCount(0)
}

const test = base.extend<{
  cmsSeededUserEmail: string
}>({
  cmsSeededUserEmail: async ({ cms, testKey }, use) => {
    const email = `e2e-${testKey}@tohuhono.com`
    await deleteUserByEmail(cms, email)
    try {
      await addUser(cms, email)
      await use(email)
    } finally {
      await deleteUserByEmail(cms, email)
    }
  },
})

test.describe("CMS Users Actions", { tag: "@cms" }, () => {
  test("admin user lifecycle persists across navigation", async ({
    cms,
    authEmail,
    cmsSeededUserEmail,
  }) => {
    if (!authEmail) {
      throw new Error("authEmail fixture option must be provided")
    }

    await expect(cms.getByText(authEmail, { exact: true })).toBeVisible()
    await expect(cms.getByRole("combobox", { name: `Role ${authEmail}` })).toContainText("admin")

    await cms.goto("/cms/pages")
    await cms.goto("/cms/users")

    const roleTrigger = cms.getByRole("combobox", { name: `Role ${cmsSeededUserEmail}` })
    await expect(cms.getByText(cmsSeededUserEmail, { exact: true })).toBeVisible()
    await expect(roleTrigger).toContainText("user")
    await expect(roleTrigger).toBeEnabled()

    await roleTrigger.click()
    await cms.getByRole("option", { name: "admin" }).click()
    await expect(roleTrigger).toContainText("admin")
    await expect(roleTrigger).toBeEnabled()

    await cms.goto("/cms/pages")
    await cms.goto("/cms/users")
    await expect(cms.getByRole("combobox", { name: `Role ${cmsSeededUserEmail}` })).toContainText(
      "admin",
    )

    const deleteButton = cms.getByRole("button", { name: `Delete ${cmsSeededUserEmail}` })
    await expect(deleteButton).toBeEnabled()
    await deleteButton.click()
    await expect(cms.getByText(cmsSeededUserEmail, { exact: true })).toHaveCount(0)

    await cms.goto("/cms/pages")
    await cms.goto("/cms/users")
    await expect(cms.getByText(cmsSeededUserEmail, { exact: true })).toHaveCount(0)
  })

  test("enforces regular user permissions and preserves page updatedBy after author deletion", async ({
    browser,
    cms,
    cmsSeededUserEmail,
    serverLog,
    testKey,
  }, testInfo) => {
    test.setTimeout(60000)
    const pageKey = `/${testKey}_author`
    const userContext = await browser.newContext()
    const userPage = await userContext.newPage()

    try {
      await completeUiLoginWithOtp({
        page: userPage,
        email: cmsSeededUserEmail,
        getLog: serverLog.read,
        storageStatePath: testInfo.outputPath("regular-user-session.json"),
      })

      await expect(userPage.getByRole("link", { name: "Users", exact: true })).toHaveCount(0)

      await userPage.getByLabel("Page path", { exact: true }).fill(pageKey)
      await userPage.getByRole("button", { name: "Add Page", exact: true }).click()
      await expect(userPage.getByRole("button", { name: pageKey, exact: true })).toBeVisible()
      await expectCmsPagePersisted(userPage, pageKey)

      const deniedResponse = await userPage.goto("/cms/users")
      expect(deniedResponse?.status()).toBeGreaterThanOrEqual(400)
      await expect(userPage.getByRole("button", { name: "Add User" })).toHaveCount(0)

      const role = cms.getByRole("combobox", { name: "Role " + cmsSeededUserEmail })
      await role.click()
      await cms.getByRole("option", { name: "admin", exact: true }).click()
      await expect(role).toContainText("admin")
      await expect(role).toBeEnabled()

      await userPage.goto("/cms/pages")
      await userPage.getByRole("button", { name: "Sign Out", exact: true }).click()
      await expect(userPage).toHaveURL("/cms/login")
      await completeUiLoginWithOtp({
        page: userPage,
        email: cmsSeededUserEmail,
        getLog: serverLog.read,
        storageStatePath: testInfo.outputPath("promoted-user-session.json"),
      })
      await userPage.goto("/cms/users")
      await expect(userPage.getByRole("button", { name: "Add User" })).toBeVisible()

      await role.click()
      await cms.getByRole("option", { name: "user", exact: true }).click()
      await expect(role).toContainText("user")
      await expect(role).toBeEnabled()

      await cms.goto("/cms/users")
      await expect(cms.getByRole("combobox", { name: `Role ${cmsSeededUserEmail}` })).toContainText(
        "user",
      )

      await userPage.goto("/cms/pages")
      await userPage.getByRole("button", { name: "Sign Out", exact: true }).click()
      await expect(userPage).toHaveURL("/cms/login")
      await deleteUserByEmail(cms, cmsSeededUserEmail)
      await cms.goto("/cms/pages")
      await expect(cms.getByRole("button", { name: pageKey, exact: true })).toBeVisible()
      await expectCmsPagePersisted(cms, pageKey)
    } finally {
      await userContext.close()
      await deletePageIfPresent(cms, pageKey)
    }
  })
})
