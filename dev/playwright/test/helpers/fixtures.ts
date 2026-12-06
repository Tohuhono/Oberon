import {
  type ConsoleMessage,
  expect,
  type BrowserContext,
  type Page,
  type TestInfo,
} from "@playwright/test"

import { test as base } from "../../base.config"

function sanitizeKeyPart(value: string) {
  return (
    value
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/gu, "_")
      .replaceAll(/^_+|_+$/gu, "")
      .slice(0, 40) || "test"
  )
}

function getTestKey(testInfo: TestInfo) {
  const fileName = testInfo.file.split("/").at(-1) ?? "spec"
  const fileKey = sanitizeKeyPart(fileName.replace(/\.spec\.[mc]?tsx?$/u, ""))
  const titleKey = sanitizeKeyPart(testInfo.title)

  return `${fileKey}_${titleKey}_${testInfo.parallelIndex}_${testInfo.repeatEachIndex}_${testInfo.retry}_${testInfo.workerIndex}`
}

export async function expectCmsPagePersisted(
  page: Page,
  key: string,
  updatedBy = "test@tohuhono.com",
) {
  const deleteButtons = page.getByRole("button", { name: `Delete ${key}`, exact: true })

  await expect
    .poll(async () => {
      const buttonCount = await deleteButtons.count()

      for (let index = 0; index < buttonCount; index++) {
        if (await deleteButtons.nth(index).isEnabled()) {
          return true
        }
      }

      return false
    })
    .toBe(true)

  await expect
    .poll(async () => {
      const updatedByCells = await page
        .getByLabel(`${key} updated by`, { exact: true })
        .allTextContents()

      return updatedByCells.includes(updatedBy)
    })
    .toBe(true)
}

async function createCmsPage(page: Page, key: string) {
  await page.goto("/cms/pages")
  const pagePathInput = page.getByLabel("Page path", { exact: true })
  await expect(pagePathInput).toBeEditable()
  await pagePathInput.fill(key)
  const addPageButton = page.getByRole("button", { name: "Add Page" })
  await expect(addPageButton).toBeEnabled()
  await addPageButton.click()
  await expect(page.getByRole("link", { name: key, exact: true })).toBeVisible()
  await expectCmsPagePersisted(page, key)
}

async function deleteCmsPages(page: Page, key: string) {
  await page.goto("/cms/pages")
  await expect(page.getByLabel("Page path", { exact: true })).toBeEditable()

  const links = page.getByRole("link", { name: key })

  const count = await links.count()
  for (let index = 0; index < count; index++) {
    const pageKey = await links.first().getAttribute("href")
    if (!pageKey) {
      throw new Error(`Missing Page key on cleanup link for ${key}`)
    }
    const deleteButton = page.getByRole("button", { name: `Delete ${pageKey}`, exact: true })
    await expect(deleteButton).toBeEnabled()
    await deleteButton.click()
    const confirmation = page.getByRole("dialog", { name: "Delete Page?" })
    await confirmation.getByRole("button", { name: "Delete", exact: true }).click()
    await expect(page.getByRole("link", { name: pageKey, exact: true })).not.toBeVisible()
  }

  expect(await links.count()).toBe(0)
}

export const test = base.extend<{
  cmsContext: BrowserContext
  cms: Page
  testKey: string
  cmsSeededPageKey: string
  errorCapture: {
    browserErrors: string[]
    clear: () => void
  }
}>({
  cmsContext: async ({ browser, authStorageStatePath }, use) => {
    if (!authStorageStatePath) {
      throw new Error("authStorageStatePath fixture option must be provided")
    }

    const context = await browser.newContext({
      storageState: authStorageStatePath,
    })

    await use(context)
    await context.close()
  },

  cms: async ({ cmsContext }, use) => {
    const cmsPage = await cmsContext.newPage()
    await use(cmsPage)
    await cmsPage.close()
  },

  testKey: async ({ browser: _browser }, use, testInfo) => {
    const key = getTestKey(testInfo)
    await use(key)
  },

  cmsSeededPageKey: async ({ cms, testKey }, use) => {
    const key = `/${testKey}`

    try {
      await createCmsPage(cms, key)
      await use(key)
    } finally {
      await deleteCmsPages(cms, key)
    }
  },

  errorCapture: async ({ cms }, use) => {
    const browserErrors: string[] = []

    const onPageError = (error: Error) => {
      browserErrors.push(error.message)
    }

    const onConsoleMessage = (message: ConsoleMessage) => {
      if (message.type() === "error") {
        browserErrors.push(message.text())
      }
    }

    cms.on("pageerror", onPageError)
    cms.on("console", onConsoleMessage)

    await use({
      browserErrors,
      clear: () => {
        browserErrors.length = 0
      },
    })

    cms.off("pageerror", onPageError)
    cms.off("console", onConsoleMessage)
  },
})

export { expect }
