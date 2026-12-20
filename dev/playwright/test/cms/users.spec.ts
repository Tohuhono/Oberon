import { completeUiLoginWithOtp } from "@dev/playwright/helpers/bootstrap"
import { expect, expectCmsPagePersisted, test as base } from "@dev/playwright/helpers/fixtures"
import { type Page } from "@playwright/test"

import { insertTextComponent } from "../helpers/editor"

async function addUser(page: Page, email: string) {
  await page.goto("/cms/users")
  await page.getByLabel("User email").fill(email)
  await page.getByRole("button", { name: "Add User" }).click()
  await expect(page.getByRole("combobox", { name: `Role ${email}` })).toBeEnabled()
}

async function deleteUserByEmail(page: Page, email: string) {
  await page.goto("/cms/users")
  await expect(page.getByLabel("User email")).toBeEditable()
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

      const role = cms.getByRole("combobox", { name: "Role " + cmsSeededUserEmail })
      await role.click()
      await cms.getByRole("option", { name: "admin", exact: true }).click()
      await expect(role).toBeEnabled()
      await userPage.goto("/cms/users")
      await expect(userPage.getByRole("button", { name: "Add User" })).toBeVisible()
      await role.click()
      await cms.getByRole("option", { name: "user", exact: true }).click()
      await expect(role).toBeEnabled()
      await userPage.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))
      await expect(userPage.getByRole("button", { name: "Add User" })).toBeHidden()
      await expect(userPage.getByRole("link", { name: "Users", exact: true })).toBeHidden()
      const deniedResponse = await userPage.goto("/cms/users")
      expect(deniedResponse?.status()).toBeGreaterThanOrEqual(400)
      await expect(userPage.getByRole("button", { name: "Add User" })).toHaveCount(0)

      await cms.goto("/cms/users")
      await expect(cms.getByRole("combobox", { name: `Role ${cmsSeededUserEmail}` })).toContainText(
        "user",
      )

      await userPage.goto("/cms/edit" + pageKey)
      await insertTextComponent(userPage)
      const draft = "Private browser draft " + testKey
      await userPage.getByRole("textbox", { name: "text", exact: true }).fill(draft)
      const preview = userPage.frameLocator("iframe#preview-frame")
      await expect(preview.getByText(draft, { exact: true })).toBeVisible()
      await userPage.getByRole("button", { name: "Sign Out", exact: true }).click()
      await expect(userPage).toHaveURL("/cms/login")
      await userContext.addCookies(await cms.context().cookies())
      await userPage.goto("/cms/pages")
      await expect(userPage.getByRole("link", { name: "Users", exact: true })).toBeVisible()
      await userPage.goto("/cms/edit" + pageKey)
      await expect(preview.getByTestId("dropzone:root:default-zone")).toBeVisible()
      await expect(preview.getByText(draft, { exact: true })).toHaveCount(0)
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
