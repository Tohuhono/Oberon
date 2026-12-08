import { expect, expectCmsPagePersisted, test } from "@dev/playwright/helpers/fixtures"

import { insertTextComponent } from "../helpers/editor"

test.describe("CMS Revisions, Unpublish, Rename, and Releases", { tag: "@cms" }, () => {
  test(
    "starts newly created Pages unpublished, supports Save/Restore/Unpublish/Rename without losing history",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey, page, request, testKey }) => {
      const v1Text = `Version one ${testKey}`
      const v2Text = `Version two ${testKey}`
      const renamedPath = `${cmsSeededPageKey}_renamed_${crypto.randomUUID().slice(0, 8)}`
      const htmlHeaders = { Accept: "text/html" }

      const initialResponse = await request.get(cmsSeededPageKey, { headers: htmlHeaders })
      expect(initialResponse.status()).toBe(404)

      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(v1Text)
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(cmsSeededPageKey))?.status()).toBe(200)
      await expect(page.getByText(v1Text, { exact: true })).toBeVisible()

      await cms.frameLocator("iframe#preview-frame").getByText(v1Text, { exact: true }).click()
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(v2Text)
      await cms.getByRole("button", { name: "Save", exact: true }).click()
      await expect(cms.getByText("Saved revision", { exact: true })).toBeVisible()

      const afterSave = await request.get(cmsSeededPageKey, { headers: htmlHeaders })
      expect(afterSave.status()).toBe(200)
      const afterSaveHtml = await afterSave.text()
      expect(afterSaveHtml).toContain(v1Text)
      expect(afterSaveHtml).not.toContain(v2Text)

      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
      ).toBeVisible()

      await cms.getByRole("button", { name: "History", exact: true }).click()
      const historyDialog = cms.getByRole("dialog", { name: "Revision History" })
      await expect(historyDialog).toBeVisible()
      await historyDialog.getByRole("button", { name: "Restore", exact: true }).first().click()
      await expect(
        cms.getByText("Restored revision as new unpublished Revision", { exact: true }),
      ).toBeVisible()

      await cms.goto("/cms/pages")
      await cms.getByRole("button", { name: `Rename ${cmsSeededPageKey}`, exact: true }).click()
      const renameDialog = cms.getByRole("dialog", { name: "Rename Page" })
      await renameDialog.getByLabel("New page path", { exact: true }).fill(renamedPath)
      await renameDialog.getByRole("button", { name: "Save Path", exact: true }).click()
      await expect(cms.getByRole("link", { name: renamedPath, exact: true })).toBeVisible()

      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)
      expect((await request.get(renamedPath, { headers: htmlHeaders })).status()).toBe(200)

      await cms.getByRole("button", { name: `Unpublish ${renamedPath}`, exact: true }).click()
      await expect(cms.getByText("Unpublished component", { exact: true })).toBeVisible()
      expect((await request.get(renamedPath, { headers: htmlHeaders })).status()).toBe(404)

      await cms.goto(`/cms/edit${renamedPath}`)
      await cms.getByRole("button", { name: "History", exact: true }).click()
      await expect(
        cms
          .getByRole("dialog", { name: "Revision History" })
          .getByRole("button", { name: "Preview" }),
      ).not.toHaveCount(0)

      await cms.goto("/cms/pages")
      await cms.getByRole("button", { name: `Delete ${renamedPath}`, exact: true }).click()
      await cms
        .getByRole("dialog", { name: "Delete Page?" })
        .getByRole("button", { name: "Delete", exact: true })
        .click()
      await expect(cms.getByRole("link", { name: renamedPath, exact: true })).toBeHidden()
    },
  )

  test(
    "stages changes in a Release, previews the Release overlaid, and publishes atomically",
    { tag: "@playground" },
    async ({ cms, cmsSeededPageKey, page, request, testKey }) => {
      const unique = crypto.randomUUID().slice(0, 8)
      const releaseTitle = `Release ${testKey} ${unique}`
      const stagedText = `Staged via release ${testKey} ${unique}`
      const movedPath = `${cmsSeededPageKey}_released_${unique}`
      const htmlHeaders = { Accept: "text/html" }

      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(stagedText)
      await cms.getByRole("button", { name: "Save", exact: true }).click()
      await expect(cms.getByText("Saved revision", { exact: true })).toBeVisible()

      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)

      await cms.goto("/cms/releases")
      await cms.getByLabel("Release title", { exact: true }).fill(releaseTitle)
      await cms.getByRole("button", { name: "Create Release", exact: true }).click()
      await expect(cms.getByRole("heading", { name: releaseTitle, exact: true })).toBeVisible()

      const releaseCard = cms.getByRole("article").filter({
        has: cms.getByRole("heading", { name: releaseTitle, exact: true }),
      })
      await releaseCard
        .getByRole("combobox", { name: `Select component for ${releaseTitle}`, exact: true })
        .click()
      await cms.getByRole("option", { name: `Page: ${cmsSeededPageKey}`, exact: true }).click()
      await releaseCard
        .getByRole("combobox", { name: `Publication action for ${releaseTitle}`, exact: true })
        .click()
      await cms.getByRole("option", { name: "Publish latest", exact: true }).click()
      await releaseCard
        .getByLabel(`Staged path for ${releaseTitle}`, { exact: true })
        .fill(movedPath)
      await releaseCard.getByRole("button", { name: "Stage change", exact: true }).click()
      await expect(releaseCard.getByText(`Rename path → ${movedPath}`)).toBeVisible()

      const previewLink = releaseCard.getByRole("link", { name: "Preview Release", exact: true })
      await expect(previewLink).toHaveAttribute(
        "href",
        new RegExp(
          `/cms/api/release-preview\\?release=.*&to=${encodeURIComponent(movedPath)}`,
          "u",
        ),
      )
      await previewLink.click()
      await expect(cms).toHaveURL(new RegExp(`${movedPath}$`, "u"))
      await expect(cms.getByText(`Previewing Release: ${releaseTitle}`)).toBeVisible()
      await expect(cms.getByText(stagedText, { exact: true })).toBeVisible()

      expect((await request.get(movedPath, { headers: htmlHeaders })).status()).toBe(404)

      await cms.getByRole("link", { name: "Exit preview", exact: true }).click()
      await expect(cms).toHaveURL(/\/cms\/releases$/u)
      await releaseCard.getByRole("button", { name: "Publish Release", exact: true }).click()
      await expect(
        cms.getByText(`Successfully published release ${releaseTitle}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(movedPath))?.status()).toBe(200)
      await expect(page.getByText(stagedText, { exact: true })).toBeVisible()
      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)

      await cms.goto("/cms/pages")
      await expectCmsPagePersisted(cms, movedPath)
      await cms.getByRole("button", { name: `Delete ${movedPath}`, exact: true }).click()
      await cms
        .getByRole("dialog", { name: "Delete Page?" })
        .getByRole("button", { name: "Delete", exact: true })
        .click()
      await expect(cms.getByRole("link", { name: movedPath, exact: true })).toBeHidden()
    },
  )
})
