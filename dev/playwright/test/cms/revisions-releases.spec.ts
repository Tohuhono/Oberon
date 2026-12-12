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

      await cms.getByRole("tab", { name: "History", exact: true }).click()
      const historyPanel = cms.getByRole("tabpanel")
      await historyPanel.getByRole("button", { name: "Restore", exact: true }).first().click()
      await expect(
        cms.getByText("Restored revision as new unpublished Revision", { exact: true }),
      ).toBeVisible()

      await cms.getByRole("tab", { name: "Page Settings", exact: true }).click()
      await cms.getByLabel("Page path", { exact: true }).fill(renamedPath)
      await cms.getByRole("button", { name: "Publish", exact: true }).click()
      await expect(cms).toHaveURL(new RegExp(`/cms/edit${renamedPath}$`, "u"))

      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)
      expect((await request.get(renamedPath, { headers: htmlHeaders })).status()).toBe(200)

      await cms.getByRole("button", { name: "Unpublish", exact: true }).click()
      await expect(cms.getByText("Unpublished component", { exact: true })).toBeVisible()
      expect((await request.get(renamedPath, { headers: htmlHeaders })).status()).toBe(404)

      await cms.getByRole("tab", { name: "History", exact: true }).click()
      await expect(
        cms.getByRole("tabpanel").getByRole("button", { name: "Preview", exact: true }),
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
      const pickerReleaseA = `Picker A ${testKey} ${unique}`
      const pickerReleaseB = `Picker B ${testKey} ${unique}`
      const initialStagedText = `Initial staged via release ${testKey} ${unique}`
      const stagedText = `Staged via release ${testKey} ${unique}`
      const movedPath = `${cmsSeededPageKey}_released_${unique}`
      const htmlHeaders = { Accept: "text/html" }
      const stageButton = cms.getByRole("button", { name: "Stage", exact: true })
      const stageDialog = cms.getByRole("dialog", { name: "Stage in Release" })
      const updatedToast = cms.getByText("Updated release", { exact: true })

      await cms.goto("/cms/releases")
      const deleteButtons = cms.getByRole("button", { name: /^Delete /u })
      while ((await deleteButtons.count()) > 0) {
        await deleteButtons.first().click()
        await cms
          .getByRole("dialog", { name: "Delete Release?" })
          .getByRole("button", { name: "Delete", exact: true })
          .click()
        await expect(cms.getByRole("dialog", { name: "Delete Release?" })).toBeHidden()
      }
      await expect(
        cms.getByText("No open Releases. Create one to stage batched changes.", { exact: true }),
      ).toBeVisible()

      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await expect(stageButton).toBeDisabled()

      await cms.goto("/cms/releases")
      await cms.getByLabel("Release title", { exact: true }).fill(releaseTitle)
      await cms.getByRole("button", { name: "Create Release", exact: true }).click()
      await expect(cms.getByText(releaseTitle, { exact: true })).toBeVisible()

      await cms.goto(`/cms/edit${cmsSeededPageKey}`)
      await cms.getByLabel("Page path", { exact: true }).fill(movedPath)
      await insertTextComponent(cms)
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(initialStagedText)
      await expect(stageButton).toBeEnabled()
      await stageButton.click()
      await expect(updatedToast).toBeVisible()
      await expect(stageDialog).toBeHidden()

      await cms.reload()
      await cms
        .frameLocator("iframe#preview-frame")
        .getByText(initialStagedText, { exact: true })
        .click()
      await cms.getByRole("textbox", { name: "text", exact: true }).fill(stagedText)
      await stageButton.click()
      await expect(updatedToast).toBeVisible()
      await expect(stageDialog).toBeHidden()

      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)

      await cms.goto("/cms/releases")
      const previewLink = cms.getByRole("link", { name: `Preview ${releaseTitle}`, exact: true })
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
      await cms.getByRole("button", { name: `Publish ${releaseTitle}`, exact: true }).click()
      await expect(
        cms.getByText(`Successfully published release ${releaseTitle}`, { exact: true }),
      ).toBeVisible()

      expect((await page.goto(movedPath))?.status()).toBe(200)
      await expect(page.getByText(stagedText, { exact: true })).toBeVisible()
      expect((await request.get(cmsSeededPageKey, { headers: htmlHeaders })).status()).toBe(404)

      await cms.goto("/cms/releases")
      for (const title of [pickerReleaseA, pickerReleaseB]) {
        await cms.getByLabel("Release title", { exact: true }).fill(title)
        await cms.getByRole("button", { name: "Create Release", exact: true }).click()
        await expect(cms.getByText(title, { exact: true })).toBeVisible()
      }

      await cms.goto(`/cms/edit${movedPath}`)
      await expect(stageButton).toBeEnabled()
      await stageButton.click()
      await expect(stageDialog).toBeVisible()
      await stageDialog.getByRole("button", { name: pickerReleaseA }).click()
      await expect(updatedToast).toBeVisible()
      await expect(stageDialog).toBeHidden()

      await cms.goto("/cms/releases")
      for (const title of [pickerReleaseA, pickerReleaseB]) {
        await cms.getByRole("button", { name: `Delete ${title}`, exact: true }).click()
        await cms
          .getByRole("dialog", { name: "Delete Release?" })
          .getByRole("button", { name: "Delete", exact: true })
          .click()
        await expect(cms.getByText(title, { exact: true })).toBeHidden()
      }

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
