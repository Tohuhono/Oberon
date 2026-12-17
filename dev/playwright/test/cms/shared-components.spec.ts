import { expect, test as base } from "@dev/playwright/helpers/fixtures"
import type { Page } from "@playwright/test"

import {
  dragComponent,
  insertComponent,
  insertTextComponent,
  replaceRichText,
} from "../helpers/editor"

async function createSharedComponent(cms: Page, name: string) {
  await cms.goto("/cms/library")
  const nameInput = cms.getByLabel("Custom component name", { exact: true })
  await expect(nameInput).toBeEditable()
  await nameInput.fill(name)
  const create = cms.getByRole("button", { name: "Create component", exact: true })
  await expect(create).toBeEnabled()
  await create.click()
  const componentLink = cms.getByRole("link", { name, exact: true })
  await expect(componentLink).toBeVisible()
  await expect(cms.getByRole("button", { name: `Delete ${name}`, exact: true })).toBeEnabled()
  await componentLink.click()
  await expect(cms).toHaveURL(/\/cms\/edit\/_shared\//u)
  await expect(cms.getByRole("button", { name: "Publish", exact: true })).toBeVisible()
  await expect(cms.getByLabel("title", { exact: true })).toHaveValue(name)
}

async function publishSharedComponent(cms: Page) {
  await cms.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(cms.getByText(/^Successfully published /u)).toBeVisible()
}

async function deleteSharedComponent(cms: Page, name: string) {
  const deleteButton = cms.getByRole("button", { name: `Delete ${name}`, exact: true })
  await expect(deleteButton).toBeEnabled()
  await deleteButton.click()
  const confirmation = cms.getByRole("dialog", { name: "Delete Custom component?" })
  await confirmation.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(cms.getByRole("link", { name, exact: true })).toHaveCount(0)
}

async function cleanUpSharedComponent(cms: Page, name: string) {
  await cms.goto("/cms/library")
  await expect(cms.getByLabel("Custom component name", { exact: true })).toBeEditable()
  if (await cms.getByRole("button", { name: `Delete ${name}`, exact: true }).count()) {
    await deleteSharedComponent(cms, name)
  }
}

const test = base.extend<{ sharedName: string; navigationName: string }>({
  sharedName: async ({ cms }, use) => {
    const name = `Shared ${crypto.randomUUID()}`
    await use(name)
    await cleanUpSharedComponent(cms, name)
  },
  navigationName: async ({ cms, sharedName }, use) => {
    const name = `${sharedName} navigation`
    await use(name)
    await cleanUpSharedComponent(cms, name)
  },
})

test.describe("CMS Shared components", { tag: "@cms" }, () => {
  test(
    "keeps a Page usable after deleting the Shared component it uses",
    { tag: "@playground" },
    async ({ cms, page, sharedName, cmsSeededPageKey: pageKey }, testInfo) => {
      testInfo.setTimeout(60_000)
      const text = `Text from ${sharedName}`
      const canvas = cms.frameLocator("iframe#preview-frame")
      const instance = canvas.getByText(text, { exact: true })

      await createSharedComponent(cms, sharedName)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(text)
      await publishSharedComponent(cms)

      await cms.goto(`/cms/edit${pageKey}`)
      await insertComponent(cms, sharedName)
      await expect(instance).toBeVisible()
      await cms.getByRole("link", { name: "Edit component", exact: true }).click()
      const backToPage = cms.getByRole("button", { name: "Back to Page", exact: true })
      await expect(backToPage).toBeVisible()
      await backToPage.click()
      await expect(cms).toHaveURL(`/cms/edit${pageKey}`)
      await expect(instance).toBeVisible()

      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${pageKey}`, { exact: true }),
      ).toBeVisible()

      const response = await page.goto(pageKey, { waitUntil: "domcontentloaded" })
      expect(response?.status()).toBe(200)
      await expect(page.getByText(text, { exact: true })).toBeVisible()

      await cms.goto("/cms/library")
      await deleteSharedComponent(cms, sharedName)
      await expect(async () => {
        const reloaded = await page.reload({ waitUntil: "domcontentloaded" })
        expect(reloaded?.status()).toBe(200)
        expect(await page.getByText(text, { exact: true }).count()).toBe(0)
        expect(await page.getByText("Shared component unavailable").count()).toBe(0)
        expect(await page.getByText(/^No configuration for \/_shared\//u).count()).toBe(0)
      }).toPass({ timeout: 10_000 })

      await cms.goto(`/cms/edit${pageKey}`)
      await expect(canvas.getByText(/^No configuration for \/_shared\//u)).toBeVisible()
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${pageKey}`, { exact: true }),
      ).toBeVisible()
    },
  )

  test(
    "undoes and redoes a change to an Exposed prop label",
    { tag: "@playground" },
    async ({ cms, sharedName }) => {
      await cms.clock.install()
      await createSharedComponent(cms, sharedName)
      await insertComponent(cms, "Container")
      await cms.getByRole("switch", { name: "Expose content", exact: true }).click()
      const label = cms.getByRole("textbox", { name: "Exposed content label", exact: true })
      await expect(label).toHaveValue("content")
      // Puck groups changes made within its 250 ms history debounce.
      await cms.clock.runFor(250)
      await label.fill("Body")
      await cms.clock.runFor(250)
      await cms.getByRole("button", { name: "Undo", exact: true }).click()
      await expect(label).toHaveValue("content")
      await cms.getByRole("button", { name: "Redo", exact: true }).click()
      await expect(label).toHaveValue("Body")
    },
  )

  test(
    "keeps Article slot children separate in the editor, Preview and published Page",
    { tag: "@playground" },
    async ({ cms, page, sharedName, navigationName, cmsSeededPageKey: pageKey }, testInfo) => {
      testInfo.setTimeout(90_000)
      const heading = "Article heading"
      const revisedHeading = "Revised article heading"
      const navigation = "Article navigation"
      const canvas = cms.frameLocator("iframe#preview-frame")
      const text = cms.getByRole("textbox", { name: "text", exact: true })
      const containers = canvas.getByTestId(/^dropzone:Container-.*:content$/u)

      await createSharedComponent(cms, navigationName)
      await insertTextComponent(cms)
      await text.fill(navigation)
      await publishSharedComponent(cms)

      await createSharedComponent(cms, sharedName)
      await insertComponent(cms, "Container")
      await insertComponent(cms, "Text", containers)
      await text.fill(heading)
      await insertComponent(cms, "Container")
      await cms.getByRole("switch", { name: "Expose content", exact: true }).click()
      await cms.getByRole("textbox", { name: "Exposed content label", exact: true }).fill("Body")
      await insertTextComponent(cms)
      await text.fill("Article caption")
      await cms.getByRole("switch", { name: "Expose text", exact: true }).click()
      await cms.getByRole("textbox", { name: "Exposed text label", exact: true }).fill("Caption")
      await publishSharedComponent(cms)

      await cms.goto(`/cms/edit${pageKey}`)
      for (let count = 1; count <= 3; count++) {
        await insertComponent(cms, "Container")
        await expect(containers).toHaveCount(count)
      }
      await insertComponent(cms, sharedName, containers.nth(0))
      await insertComponent(cms, sharedName, containers.nth(1))

      const firstBody = containers.nth(0).getByTestId(/^dropzone:/u)
      const secondBody = containers.nth(1).getByTestId(/^dropzone:/u)
      await insertComponent(cms, "Text", secondBody)
      await text.fill("Second body")
      await expect(secondBody.getByText("Second body", { exact: true })).toBeVisible()
      await insertComponent(cms, navigationName, firstBody)
      await expect(firstBody.getByText(navigation, { exact: true })).toBeVisible()
      await expect(secondBody.getByText(navigation, { exact: true })).toHaveCount(0)
      for (const [index, caption] of ["First caption", "Second caption"].entries()) {
        const instance = containers.nth(index)
        await instance.getByText("Article caption", { exact: true }).click()
        await replaceRichText(cms.getByRole("textbox", { name: "Caption", exact: true }), caption)
        await expect(instance.getByText(caption, { exact: true })).toBeVisible()
      }

      const destination = containers.nth(2)
      await dragComponent(
        cms,
        containers.nth(0).getByText(heading, { exact: true }),
        destination,
        true,
      )
      await expect(destination.getByText("First caption", { exact: true })).toBeVisible()
      await expect(destination.getByText(navigation, { exact: true })).toBeVisible()
      await expect(containers.nth(0).getByText(heading, { exact: true })).toHaveCount(0)

      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${pageKey}`, { exact: true }),
      ).toBeVisible()
      const firstResponse = await page.goto(pageKey)
      expect(firstResponse?.status()).toBe(200)
      await expect(page.getByText(heading, { exact: true })).toHaveCount(2)
      await expect(page.getByText(navigation, { exact: true })).toHaveCount(1)

      await canvas.getByText(heading, { exact: true }).first().click()
      await cms.getByRole("link", { name: "Edit component", exact: true }).click()
      await expect(cms).toHaveURL(/\/cms\/edit\/_shared\//u)
      await expect(cms.getByRole("button", { name: "Back to Page", exact: true })).toBeVisible()
      await expect(canvas.getByText(heading, { exact: true })).toHaveCount(1)
      await canvas.getByText(heading, { exact: true }).click()
      await cms.getByRole("tab", { name: "Page Settings", exact: true }).click()
      await replaceRichText(text, revisedHeading)
      await publishSharedComponent(cms)
      await cms.getByRole("button", { name: "Back to Page", exact: true }).click()

      await expect(canvas.getByText(revisedHeading, { exact: true })).toHaveCount(2)
      await expect(canvas.getByText("Second body", { exact: true })).toHaveCount(1)
      await expect(canvas.getByText("First caption", { exact: true })).toBeVisible()
      await expect(canvas.getByText("Second caption", { exact: true })).toBeVisible()
      await expect(canvas.getByText(navigation, { exact: true })).toHaveCount(1)

      await cms.goto(`/cms/preview${pageKey}`)
      await expect(cms.getByText(revisedHeading, { exact: true })).toHaveCount(2)
      await expect(cms.getByText("Second body", { exact: true })).toBeVisible()
      await expect(cms.getByText("First caption", { exact: true })).toBeVisible()
      await expect(cms.getByText("Second caption", { exact: true })).toBeVisible()
      await expect(cms.getByText(navigation, { exact: true })).toHaveCount(1)

      const response = await page.goto(pageKey)
      expect(response?.status()).toBe(200)
      await expect(page.getByText(revisedHeading, { exact: true })).toHaveCount(2)
      await expect(page.getByText("Second body", { exact: true })).toBeVisible()
      await expect(page.getByText("First caption", { exact: true })).toBeVisible()
      await expect(page.getByText("Second caption", { exact: true })).toBeVisible()
      await expect(page.getByText(navigation, { exact: true })).toHaveCount(1)
    },
  )

  test(
    "applies Tailwind styles from Shared components and Exposed className props on published Pages",
    { tag: "@playground" },
    async ({ cms, page, sharedName, cmsSeededPageKey: pageKey }, testInfo) => {
      testInfo.setTimeout(60_000)
      const sharedText = `Shared styled ${sharedName}`
      const exposedText = `Exposed styled ${sharedName}`
      const text = cms.getByRole("textbox", { name: "text", exact: true })
      const className = cms.getByRole("combobox", { name: "Custom classes", exact: true })

      await createSharedComponent(cms, sharedName)
      await insertTextComponent(cms)
      await text.fill(sharedText)
      await className.fill("p-1")

      await insertTextComponent(cms)
      await text.fill(exposedText)
      await cms.getByRole("switch", { name: "Expose className", exact: true }).click()
      await cms
        .getByRole("textbox", { name: "Exposed className label", exact: true })
        .fill("Wrapper style")
      await publishSharedComponent(cms)

      await cms.goto(`/cms/edit${pageKey}`)
      await insertComponent(cms, sharedName)
      const canvas = cms.frameLocator("iframe#preview-frame")
      await expect(canvas.getByText(sharedText, { exact: true })).toBeVisible()
      await cms.getByRole("combobox", { name: "Custom classes", exact: true }).fill("p-2")

      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${pageKey}`, { exact: true }),
      ).toBeVisible()

      const response = await page.goto(pageKey)
      expect(response?.status()).toBe(200)
      await expect(page.getByText(sharedText, { exact: true }).locator("..")).toHaveCSS(
        "padding",
        "4px",
      )
      await expect(page.getByText(exposedText, { exact: true }).locator("..")).toHaveCSS(
        "padding",
        "8px",
      )
    },
  )
})
