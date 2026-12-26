import { expect, expectCmsPagePersisted, test } from "@dev/playwright/helpers/fixtures"

import { insertTextComponent, replaceRichText } from "../helpers/editor"

test.describe("CMS Pages Actions", { tag: "@cms" }, () => {
  test("keeps a new page pending until saving and refreshing finish", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const key = `${cmsSeededPageKey}_pending`
    const save = Promise.withResolvers<undefined>()
    const refresh = Promise.withResolvers<undefined>()
    const add = cms.getByRole("button", { name: "Add Page", exact: true })
    const pending = async () => {
      await expect(add).toBeDisabled()
      await expect(cms.getByRole("button", { name: key, exact: true })).toBeDisabled()
      await expect(cms.getByRole("button", { name: `Copy ${key}`, exact: true })).toBeDisabled()
      await expect(cms.getByRole("button", { name: `Delete ${key}`, exact: true })).toBeDisabled()
      await expect(cms.locator(`a[href="/cms/edit${key}"]`)).toHaveCount(0)
    }
    await cms.route(
      "**/rpc/pages/add",
      async (route) => {
        await save.promise
        await route.continue()
      },
      { times: 1 },
    )
    await cms.route(
      "**/rpc/pages/list",
      async (route) => {
        await refresh.promise
        await route.continue()
      },
      { times: 1 },
    )

    try {
      await cms.getByLabel("Page path", { exact: true }).fill(key)
      await add.click()
      await pending()
      const refreshing = cms.waitForRequest("**/rpc/pages/list")
      save.resolve(undefined)
      await refreshing
      await pending()
    } finally {
      save.resolve(undefined)
      refresh.resolve(undefined)
    }

    await expectCmsPagePersisted(cms, key)
    await expect(cms.getByRole("button", { name: "Add Page", exact: true })).toBeEnabled()
    await cms.reload()
    await expect(cms.getByRole("button", { name: key, exact: true })).toHaveCount(1)
    await expectCmsPagePersisted(cms, key)
  })

  test("keeps a rejected path and preserves the view when refresh fails after a successful add", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const input = cms.getByLabel("Page path", { exact: true })
    const add = cms.getByRole("button", { name: "Add Page", exact: true })
    await input.fill(cmsSeededPageKey)
    await add.click()
    await expect(cms.getByRole("alert").filter({ hasText: "already exists" })).toBeVisible()
    await expect(input).toHaveValue(cmsSeededPageKey)

    const key = `${cmsSeededPageKey}_retry`
    await cms.route("**/rpc/pages/list", (route) => route.abort(), { times: 1 })
    await input.fill(key)
    await add.click()
    await expect(
      cms.getByText("Changes saved. Could not refresh data.", { exact: true }),
    ).toBeVisible()
    await expect(input).toHaveValue("")
    await expect(add).toBeEnabled()
    await expect(cms.getByRole("button", { name: cmsSeededPageKey, exact: true })).toBeVisible()
    await cms.reload()
    await expectCmsPagePersisted(cms, key)
  })

  test("keeps rejected rename input and blocks editing after dismissing a pending deletion", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const target = cmsSeededPageKey + "_taken"
    await cms.getByLabel("Page path", { exact: true }).fill(target)
    await cms.getByRole("button", { name: "Add Page", exact: true }).click()
    await expectCmsPagePersisted(cms, target)
    await cms.getByRole("button", { name: target, exact: true }).click()
    const input = cms.getByLabel("Rename " + target, { exact: true })
    await input.fill(cmsSeededPageKey)
    await input.press("Enter")
    await expect(cms.getByRole("alert").filter({ hasText: /exist|use|taken/iu })).toBeVisible()
    await expect(input).toHaveValue(cmsSeededPageKey)
    await input.press("Escape")
    const deletion = Promise.withResolvers<undefined>()
    await cms.route(
      "**/rpc/components/delete",
      async (route) => {
        await deletion.promise
        await route.continue()
      },
      { times: 1 },
    )
    try {
      const trigger = cms.getByRole("button", { name: "Delete " + target, exact: true })
      await trigger.click()
      const dialog = cms.getByRole("dialog", { name: "Delete Page?" })
      await dialog.getByRole("button", { name: "Delete", exact: true }).click()
      await cms.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeDisabled()
      await expect(cms.locator('a[href="/cms/edit' + target + '"]')).toHaveCount(0)
    } finally {
      deletion.resolve(undefined)
    }
    await expect(cms.getByRole("button", { name: target, exact: true })).toBeHidden()
  })
  test("copies the latest Revision saved after Pages opened", async ({ cms, cmsSeededPageKey }) => {
    const copy = `${cmsSeededPageKey}_copy`
    const text = `Unpublished edit to ${cmsSeededPageKey}`
    const editor = await cms.context().newPage()
    await editor.goto(`/cms/edit${cmsSeededPageKey}`)
    await insertTextComponent(editor)
    await replaceRichText(editor.getByRole("textbox", { name: "text", exact: true }), text)
    await editor.getByRole("button", { name: "Save", exact: true }).click()
    await expect(editor.getByText("Saved revision", { exact: true })).toBeVisible()
    await editor.close()

    await cms.getByRole("button", { name: `Copy ${cmsSeededPageKey}`, exact: true }).click()
    await expectCmsPagePersisted(cms, copy)
    await cms.goto(`/cms/edit${copy}`)
    await expect(
      cms.frameLocator("iframe#preview-frame").getByText(text, { exact: true }),
    ).toBeVisible()
  })

  test("does not show old content after deleting and recreating a Page", async ({
    cms,
    cmsSeededPageKey,
    page,
    request,
    testKey,
  }) => {
    const text = `Deleted page ${testKey}`
    const htmlHeaders = { Accept: "text/html" }
    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await insertTextComponent(cms)
    await cms.getByRole("textbox", { name: "text", exact: true }).fill(text)
    await cms.getByRole("button", { name: "Publish", exact: true }).click()
    await expect(
      cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
    ).toBeVisible()

    const published = await page.goto(cmsSeededPageKey)
    expect(published?.status()).toBe(200)
    await expect(page.getByText(text, { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByText(text, { exact: true })).toBeVisible()

    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    const preview = cms.frameLocator("iframe#preview-frame")
    await expect(preview.getByText(text, { exact: true })).toBeVisible()
    await cms.goto("/cms/pages")
    await cms.getByRole("button", { name: `Delete ${cmsSeededPageKey}`, exact: true }).click()
    await cms
      .getByRole("dialog", { name: "Delete Page?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click()
    await expect(cms.getByRole("dialog", { name: "Delete Page?" })).toBeHidden()
    await expect(cms.getByRole("button", { name: cmsSeededPageKey, exact: true })).toBeHidden()
    const deleted = await page.reload()
    expect(deleted?.status()).toBe(404)
    await expect(page.getByText(text, { exact: true })).toBeHidden()

    await cms.getByLabel("Page path", { exact: true }).fill(cmsSeededPageKey)
    await cms.getByRole("button", { name: "Add Page", exact: true }).click()
    await expectCmsPagePersisted(cms, cmsSeededPageKey)
    const recreatedUnpublished = await request.get(cmsSeededPageKey, { headers: htmlHeaders })
    expect(recreatedUnpublished.status()).toBe(404)

    await cms.goto(`/cms/edit${cmsSeededPageKey}`)
    await expect(cms.locator("iframe#preview-frame")).toBeVisible()
    await expect(preview.getByTestId("dropzone:root:default-zone")).toBeVisible()
    await expect(preview.getByText(text, { exact: true })).toHaveCount(0)
    await cms.getByRole("button", { name: "Publish", exact: true }).click()
    await expect(
      cms.getByText(`Successfully published ${cmsSeededPageKey}`, { exact: true }),
    ).toBeVisible()
    const recreated = await request.get(cmsSeededPageKey, { headers: htmlHeaders })
    expect(recreated.status()).toBe(200)
    expect(await recreated.text()).not.toContain(text)
  })
})
