import { expect, test } from "@dev/playwright/helpers/fixtures"
import type { Locator, Page } from "@playwright/test"

import { insertTextComponent } from "../helpers/editor"

async function waitForEditorPreview(cms: Page) {
  await expect(cms.getByRole("group", { name: "Viewport size", exact: true })).toBeVisible()
  await expect(cms.getByRole("button", { name: "Preview mode", exact: true })).toBeVisible()
  await expect(cms.locator("iframe#preview-frame")).toBeVisible()
}

async function openMenuWithItem(button: Locator, item: Locator) {
  await expect(button).toBeVisible()
  await expect(button).toBeEnabled()
  await button.click()
  await expect(item).toBeVisible()
}

async function selectMenuItem(button: Locator, item: Locator) {
  await openMenuWithItem(button, item)
  await item.click()
  await expect(item).toBeHidden()
}

test.describe("CMS Edit Actions", { tag: "@cms" }, () => {
  test("publishes from editor", async ({ cms, cmsSeededPageKey }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)

    const publishButton = cms.getByRole("button", {
      name: "Publish",
      exact: true,
    })

    await expect(publishButton).toBeEnabled()
    await publishButton.click()
    await expect(
      cms.getByText(`Successfully published ${cmsSeededPageKey}`, {
        exact: true,
      }),
    ).toBeVisible()

    await cms.goto(cmsSeededPageKey)
    await expect(cms).toHaveURL(cmsSeededPageKey)
  })

  test("shows modern header actions without legacy sidebar toggle", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)

    await expect(cms.getByRole("button", { name: "Preview", exact: true })).toBeVisible()
    await expect(cms.getByRole("button", { name: "View", exact: true })).toBeVisible()
    await expect(cms.getByRole("button", { name: "Publish", exact: true })).toBeVisible()
  })

  test(
    "undoes and redoes a Page text edit",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey }) => {
      await cms.clock.install()
      await cms.goto(`/cms/edit${cmsSeededPageKey}`)

      const undo = cms.getByRole("button", { name: "Undo", exact: true })
      const redo = cms.getByRole("button", { name: "Redo", exact: true })
      await expect(undo).toBeDisabled()
      await expect(redo).toBeDisabled()

      await insertTextComponent(cms)
      await cms.clock.runFor(250)
      const text = "Page editor history"
      const content = cms.getByRole("textbox", { name: "text", exact: true })
      const previewText = cms.frameLocator("iframe#preview-frame").getByText(text, { exact: true })
      await content.fill(text)
      await expect(previewText).toBeVisible()
      await cms.clock.runFor(250)

      await undo.click()
      await expect(content).toHaveValue("")
      await expect(previewText).toHaveCount(0)

      await redo.click()
      await expect(previewText).toBeVisible()
      await expect(redo).toBeDisabled()
    },
  )

  test("provides viewport controls for the preview", async ({ cms, cmsSeededPageKey }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)

    const viewportControls = cms.getByRole("group", {
      name: "Viewport size",
      exact: true,
    })

    await expect(viewportControls).toBeVisible()

    const frame = cms.locator("iframe#preview-frame")
    await expect(frame).toBeVisible()
    let fullWidth = 0
    await expect
      .poll(async () => {
        fullWidth = (await frame.boundingBox())?.width ?? 0
        return fullWidth
      })
      .toBeGreaterThan(0)

    await viewportControls.getByRole("button", { name: "Small", exact: true }).click()

    await expect.poll(async () => (await frame.boundingBox())?.width ?? 0).toBeLessThan(fullWidth)
  })

  test(
    "publishes changes to the prebuilt example page without a rebuild",
    { tag: "@playground" },
    async ({ cms, page, request, testKey, errorCapture }) => {
      const text = `Published example ${testKey}`
      const htmlHeaders = { Accept: "text/html" }
      await page.goto("/example")
      await expect(
        page.getByText("This is an example page you can edit or delete.", { exact: true }),
      ).toBeVisible()
      await page.reload()
      await expect(page.getByText(text, { exact: true })).toBeHidden()

      await cms.goto("/cms/edit/example")
      await waitForEditorPreview(cms)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(text)
      const preview = cms.frameLocator("iframe#preview-frame")
      await expect(preview.getByText(text, { exact: true })).toBeVisible()

      try {
        await cms.getByRole("button", { name: "Publish", exact: true }).click()
        await expect(
          cms.getByText("Successfully published /example", { exact: true }),
        ).toBeVisible()

        const published = await request.get("/example", { headers: htmlHeaders })
        expect(published.status()).toBe(200)
        expect(await published.text()).toContain(text)
        await page.reload()
        await expect(page.getByText(text, { exact: true })).toBeVisible()

        await cms.goto("/cms/pages")
        errorCapture.clear()
        await cms.getByRole("link", { name: "/example", exact: true }).click()
        await expect(cms.getByText(text, { exact: true })).toBeVisible()
        expect(errorCapture.browserErrors).toEqual([])
      } finally {
        await cms.goto("/cms/edit/example")
        await expect(preview.getByText(text, { exact: true })).toBeVisible()
        await preview.getByText(text, { exact: true }).click()
        await preview.getByRole("button", { name: "Delete", exact: true }).click()
        await expect(preview.getByText(text, { exact: true })).toBeHidden()
        await cms.getByRole("button", { name: "Publish", exact: true }).click()
        await expect(
          cms.getByText("Successfully published /example", { exact: true }),
        ).toBeVisible()
        const restored = await request.get("/example", { headers: htmlHeaders })
        expect(await restored.text()).not.toContain(text)
      }
    },
  )

  test(
    "preserves Page styling and immutable CSS assets after a text-only edit",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey, page, request, testKey }) => {
      const firstText = `First publication ${testKey}`
      const secondText = `Second publication ${testKey}`
      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await waitForEditorPreview(cms)
      const preview = cms.frameLocator("iframe#preview-frame")
      await expect(preview.getByText(firstText, { exact: true })).toHaveCount(0)
      await expect(preview.getByText(secondText, { exact: true })).toHaveCount(0)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(firstText)
      await cms.getByRole("combobox", { name: "Custom Classes", exact: true }).fill("p-1")
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
      await expect(page.getByText(firstText, { exact: true })).toHaveCSS("padding", "4px")
      const stylesheets = await page
        .locator('link[rel="stylesheet"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")))
      expect(stylesheets.length).toBeGreaterThan(0)
      const assets = []
      for (const href of stylesheets) {
        if (!href) throw new Error("Published Page has a stylesheet without a URL")
        const response = await request.get(href)
        expect(response.status()).toBe(200)
        expect(response.headers()["content-type"]).toContain("text/css")
        assets.push({ href, css: await response.text() })
      }

      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await waitForEditorPreview(cms)
      await expect(preview.getByText(firstText, { exact: true })).toHaveCount(1)
      await expect(preview.getByText(secondText, { exact: true })).toHaveCount(0)
      await preview.getByText(firstText, { exact: true }).click()
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(secondText)
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
      await expect(page.getByText(secondText, { exact: true })).toHaveCSS("padding", "4px")
      await expect(page.getByText(firstText, { exact: true })).toBeHidden()
      for (const { href, css } of assets) {
        const unchanged = await request.get(href)
        expect(unchanged.status()).toBe(200)
        expect(await unchanged.text()).toBe(css)
      }
    },
  )

  test(
    "publishes a text component with a className",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey, errorCapture }) => {
      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await waitForEditorPreview(cms)

      await insertTextComponent(cms)

      const pageSettingsTab = cms.getByRole("tab", { name: "Page Settings", exact: true })
      await expect(pageSettingsTab).toHaveAttribute("aria-selected", "true")

      const inspectorPanel = cms.getByRole("tabpanel")
      const textInput = inspectorPanel.getByRole("textbox", { name: "text", exact: true })
      await expect(textInput).toBeVisible()
      await textInput.fill("Welcome to OberonCMS")

      const classNameInput = inspectorPanel.getByRole("combobox", {
        name: "Custom Classes",
        exact: true,
      })
      await expect(classNameInput).toBeVisible()
      await classNameInput.fill("p-1")

      const publishButton = cms.getByRole("button", {
        name: "Publish",
        exact: true,
      })

      await publishButton.click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, {
          exact: true,
        }),
      ).toBeVisible()

      errorCapture.clear()
      await cms.goto(cmsSeededPageKey)
      await expect(cms).toHaveURL(cmsSeededPageKey)
      const publishedText = cms.getByText("Welcome to OberonCMS", { exact: true })
      await expect(publishedText).toBeVisible()
      await expect(publishedText).toHaveCSS("padding", "4px")
      expect(errorCapture.browserErrors).toEqual([])
    },
  )
})

test.describe("CMS Edit Theme Modes", { tag: "@tdd" }, () => {
  test("applies preview follow mode when editor mode changes", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)

    const frameHtml = cms.frameLocator("iframe#preview-frame").locator("html")
    const previewModeButton = cms.getByRole("button", {
      name: "Preview mode",
      exact: true,
    })
    const previewModeMenu = cms.getByRole("menu").filter({
      has: cms.getByRole("menuitem", { name: "Follow", exact: true }),
    })
    const editorThemeToggle = cms.getByRole("button", {
      name: "Toggle theme",
      exact: true,
    })
    const editorThemeMenu = cms.getByRole("menu").filter({
      has: cms.getByRole("menuitem", { name: "System", exact: true }),
    })
    const previewFollowItem = previewModeMenu.getByRole("menuitem", {
      name: "Follow",
      exact: true,
    })
    const editorLightItem = editorThemeMenu.getByRole("menuitem", {
      name: "Light",
      exact: true,
    })
    const editorDarkItem = editorThemeMenu.getByRole("menuitem", {
      name: "Dark",
      exact: true,
    })

    await selectMenuItem(previewModeButton, previewFollowItem)

    await selectMenuItem(editorThemeToggle, editorLightItem)
    await expect(frameHtml).not.toHaveClass(/dark/u)

    await selectMenuItem(editorThemeToggle, editorDarkItem)
    await expect(frameHtml).toHaveClass(/dark/u)
  })

  test("applies explicit preview light and dark modes", async ({ cms, cmsSeededPageKey }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)

    const frameHtml = cms.frameLocator("iframe#preview-frame").locator("html")
    const previewModeButton = cms.getByRole("button", {
      name: "Preview mode",
      exact: true,
    })
    const previewModeMenu = cms.getByRole("menu").filter({
      has: cms.getByRole("menuitem", { name: "Follow", exact: true }),
    })
    const previewLightItem = previewModeMenu.getByRole("menuitem", {
      name: "Light",
      exact: true,
    })
    const previewDarkItem = previewModeMenu.getByRole("menuitem", {
      name: "Dark",
      exact: true,
    })

    await selectMenuItem(previewModeButton, previewDarkItem)
    await expect(frameHtml).toHaveClass(/dark/u)

    await selectMenuItem(previewModeButton, previewLightItem)
    await expect(frameHtml).not.toHaveClass(/dark/u)

    await selectMenuItem(previewModeButton, previewDarkItem)
    await expect(frameHtml).toHaveClass(/dark/u)
  })

  test("hides preview mode controls outside editor pages", async ({ cms }) => {
    await cms.goto("/cms/pages")

    await expect(cms.getByRole("button", { name: "Preview mode", exact: true })).toHaveCount(0)
  })

  test("resets preview mode to follow on editor remount", async ({ cms, cmsSeededPageKey }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)

    const frameHtml = cms.frameLocator("iframe#preview-frame").locator("html")
    const previewModeButton = cms.getByRole("button", {
      name: "Preview mode",
      exact: true,
    })
    const previewModeMenu = cms.getByRole("menu").filter({
      has: cms.getByRole("menuitem", { name: "Follow", exact: true }),
    })
    const previewDarkItem = previewModeMenu.getByRole("menuitem", {
      name: "Dark",
      exact: true,
    })
    const editorThemeToggle = cms.getByRole("button", {
      name: "Toggle theme",
      exact: true,
    })
    const editorThemeMenu = cms.getByRole("menu").filter({
      has: cms.getByRole("menuitem", { name: "System", exact: true }),
    })
    const editorLightItem = editorThemeMenu.getByRole("menuitem", {
      name: "Light",
      exact: true,
    })
    const editorDarkItem = editorThemeMenu.getByRole("menuitem", {
      name: "Dark",
      exact: true,
    })

    await selectMenuItem(editorThemeToggle, editorLightItem)
    await expect(frameHtml).not.toHaveClass(/dark/u)

    await selectMenuItem(previewModeButton, previewDarkItem)
    await expect(frameHtml).toHaveClass(/dark/u)

    await cms.goto("/cms/pages")
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)

    await expect(frameHtml).not.toHaveClass(/dark/u)

    await selectMenuItem(editorThemeToggle, editorDarkItem)
    await expect(frameHtml).toHaveClass(/dark/u)
  })
})
