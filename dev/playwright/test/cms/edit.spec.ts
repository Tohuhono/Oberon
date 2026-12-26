import { expect, test } from "@dev/playwright/helpers/fixtures"
import type { Locator, Page } from "@playwright/test"

import { insertComponent, insertTextComponent, replaceRichText } from "../helpers/editor"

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
  test("keeps edits made while Save refreshes the document", async ({ cms, cmsSeededPageKey }) => {
    await cms.goto("/cms/edit" + cmsSeededPageKey)
    await insertTextComponent(cms)
    const field = cms.getByRole("textbox", { name: "text", exact: true })
    await field.fill("Saved content")
    const resume = Promise.withResolvers<undefined>()
    const started = Promise.withResolvers<undefined>()
    let intercepted = false
    await cms.route("**/rpc/**", async (route) => {
      const request = route.request()
      const isDocumentRefresh =
        !intercepted &&
        (request.url().endsWith("/rpc/components/document") ||
          (request.url().endsWith("/__batch__") &&
            Boolean(request.postData()?.includes("/components/document"))))
      if (!isDocumentRefresh) {
        await route.fallback()
        return
      }
      intercepted = true
      started.resolve(undefined)
      await resume.promise
      await route.fallback()
    })
    const save = cms.getByRole("button", { name: "Save", exact: true })
    try {
      await save.click()
      await started.promise
      await replaceRichText(field, "New unsaved content")
    } finally {
      resume.resolve(undefined)
    }
    await expect(save).toBeEnabled()
    await expect(field).toHaveText("New unsaved content")
    await expect(cms.getByRole("button", { name: "Undo", exact: true })).toBeEnabled()
    await cms.reload()
    await expect(
      cms.frameLocator("iframe#preview-frame").getByText("New unsaved content", { exact: true }),
    ).toBeVisible()
  })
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

  test(
    "keeps inline text focus across keystrokes and Backspace inside a slot",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey }) => {
      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await waitForEditorPreview(cms)

      const preview = cms.frameLocator("iframe#preview-frame")
      const sidebarField = cms.getByRole("textbox", { name: "text", exact: true })

      await insertComponent(cms, "Container")
      const containerSlot = preview.getByTestId(/^dropzone:Container-.*:content$/u)
      await insertComponent(cms, "Text", containerSlot)

      const inlineEditor = containerSlot.getByRole("textbox")
      await inlineEditor.click()

      await cms.keyboard.press("a")
      await expect(sidebarField).toHaveText("a")
      await cms.keyboard.press("b")
      await expect(sidebarField).toHaveText("ab")
      await cms.keyboard.press("c")
      await expect(sidebarField).toHaveText("abc")

      await cms.keyboard.press("Backspace")
      await expect(sidebarField).toHaveText("ab")
      await cms.keyboard.press("Backspace")
      await expect(sidebarField).toHaveText("a")
      await expect(inlineEditor).toHaveText("a")

      await cms.keyboard.press("d")
      await expect(inlineEditor).toHaveText("ad")
      await expect(sidebarField).toHaveText("ad")

      await cms.reload()
      await waitForEditorPreview(cms)
      await expect(preview.getByText("ad", { exact: true })).toBeVisible()
    },
  )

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
      await expect(content).toHaveText("")
      await expect(previewText).toHaveCount(0)

      await redo.click()
      await expect(previewText).toBeVisible()
      await expect(redo).toBeDisabled()
    },
  )

  test(
    "provides viewport controls for the preview",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey }) => {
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
    },
  )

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

        errorCapture.clear()
        await cms.goto("/example")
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
      await cms.getByRole("combobox", { name: "Custom classes", exact: true }).fill("p-1")
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
      await expect(page.getByText(firstText, { exact: true }).locator("..")).toHaveCSS(
        "padding",
        "4px",
      )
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
      await replaceRichText(cms.getByRole("textbox", { name: "text", exact: true }), secondText)
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
      await expect(page.getByText(secondText, { exact: true }).locator("..")).toHaveCSS(
        "padding",
        "4px",
      )
      await expect(page.getByText(firstText, { exact: true })).toBeHidden()
      for (const { href, css } of assets) {
        const unchanged = await request.get(href)
        expect(unchanged.status()).toBe(200)
        expect(await unchanged.text()).toBe(css)
      }
    },
  )

  test("authors, edits, and removes rich text links with the Oberon page picker", async ({
    cms,
    cmsSeededPageKey,
    page,
  }) => {
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)
    await insertTextComponent(cms)

    const content = cms.getByRole("textbox", { name: "text", exact: true })
    await content.fill("Read our docs")
    await content.press("ControlOrMeta+a")

    await cms.getByRole("button", { name: "Add link", exact: true }).click()
    const linkInput = cms.getByRole("combobox", { name: "Link URL", exact: true })
    await expect(linkInput).toBeVisible()
    await expect(cms.getByRole("option", { name: "/example", exact: true })).toBeVisible()
    await cms.getByRole("option", { name: "/example", exact: true }).click()

    const preview = cms.frameLocator("iframe#preview-frame")
    const canvasLink = preview.getByRole("link", { name: "Read our docs", exact: true })
    await expect(canvasLink).toHaveAttribute("href", "/example")

    await expect(linkInput).toBeHidden()
    await cms.getByRole("button", { name: "Save", exact: true }).click()
    await expect(cms.getByText("Saved revision", { exact: true })).toBeVisible()
    await cms.reload()
    await waitForEditorPreview(cms)
    await canvasLink.click({ position: { x: 4, y: 4 } })
    await expect(cms).toHaveURL(new RegExp(`/cms/edit${cmsSeededPageKey}$`, "u"))
    const inlineEditLink = preview.getByRole("button", { name: "Edit link", exact: true })
    await expect(inlineEditLink).toBeVisible()
    await inlineEditLink.click()
    await expect(linkInput).toHaveValue("/example")
    await expect(cms.getByRole("option", { name: "/example", exact: true })).toBeVisible()
    const newTab = cms.getByRole("switch", { name: "Open in new tab", exact: true })
    await newTab.press("Space")
    await expect(newTab).toBeChecked()
    await linkInput.fill("https://oberoncms.com")
    await cms.getByRole("button", { name: "Apply", exact: true }).click()
    await expect(canvasLink).toHaveAttribute("href", "https://oberoncms.com")

    await cms.getByRole("button", { name: "Publish", exact: true }).click()
    await expect(
      cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
    ).toBeVisible()

    expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
    const publishedLink = page.getByRole("link", { name: "Read our docs", exact: true })
    await expect(publishedLink).toHaveAttribute("href", "https://oberoncms.com")
    await expect(publishedLink).toHaveAttribute("target", "_blank")
    await expect(publishedLink).toHaveAttribute("rel", "noopener noreferrer")

    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await waitForEditorPreview(cms)
    await preview
      .getByRole("link", { name: "Read our docs", exact: true })
      .click({ position: { x: 4, y: 4 } })
    const sidebarLink = cms
      .getByRole("tabpanel")
      .getByRole("link", { name: "Read our docs", exact: true })
    await sidebarLink.click()
    await expect(cms).toHaveURL(new RegExp(`/cms/edit${cmsSeededPageKey}$`, "u"))
    await cms.getByRole("button", { name: "Edit link", exact: true }).click()
    await expect(linkInput).toHaveValue("https://oberoncms.com")
    await cms.getByRole("button", { name: "Remove", exact: true }).click()
    await expect(preview.getByRole("link", { name: "Read our docs", exact: true })).toHaveCount(0)
    await expect(preview.getByText("Read our docs", { exact: true })).toBeVisible()
  })
})

test.describe("CMS Edit Theme Modes", { tag: ["@cms", "@playground"] }, () => {
  test("applies follow, explicit light/dark, and remount reset preview theme modes", async ({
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
    const previewLightItem = previewModeMenu.getByRole("menuitem", {
      name: "Light",
      exact: true,
    })
    const previewDarkItem = previewModeMenu.getByRole("menuitem", {
      name: "Dark",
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

    await selectMenuItem(previewModeButton, previewLightItem)
    await expect(frameHtml).not.toHaveClass(/dark/u)

    await selectMenuItem(editorThemeToggle, editorLightItem)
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
