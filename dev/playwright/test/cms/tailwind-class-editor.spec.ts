import { expect, test } from "@dev/playwright/helpers/fixtures"
import type { Page } from "@playwright/test"

import { insertTextComponent } from "../helpers/editor"

async function openTextClassEditor(cms: Page, pageKey: string, label: string) {
  await cms.goto(`/cms/edit${pageKey}`)
  await expect(cms.locator("iframe#preview-frame")).toBeVisible()
  await insertTextComponent(cms)

  const inspectorPanel = cms.getByRole("tabpanel")
  const textInput = inspectorPanel.getByRole("textbox", { name: "text", exact: true })
  await textInput.fill(label)

  const previewFrame = cms.frameLocator("iframe#preview-frame")
  const previewElement = previewFrame
    .locator("div:has(> div[data-puck-overlay-portal] > div > .rich-text)")
    .filter({ hasText: label })
  await expect(previewElement).toBeVisible()

  return { inspectorPanel, previewElement }
}

test.describe("Tailwind class editor", { tag: "@playground" }, () => {
  test("adds, edits, overrides, and removes structured rules", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const { inspectorPanel, previewElement } = await openTextClassEditor(
      cms,
      cmsSeededPageKey,
      "Structured rules preview",
    )

    await inspectorPanel.getByRole("combobox", { name: "Custom classes", exact: true }).fill("")
    await expect(previewElement).toHaveAttribute("class", "p-2")

    await inspectorPanel.getByRole("combobox", { name: "Value for Padding", exact: true }).click()
    await cms.getByRole("option", { name: "8", exact: true }).click()
    await expect(previewElement).toHaveAttribute("class", "p-8")

    await inspectorPanel.getByRole("combobox", { name: "Rule for new rule", exact: true }).click()
    await cms.getByRole("option", { name: "Padding", exact: true }).click()
    await expect(previewElement).toHaveAttribute("class", "p-8 sm:p-4")

    await inspectorPanel.getByRole("combobox", { name: "Rule for new rule", exact: true }).click()
    await cms.getByRole("option", { name: "Width", exact: true }).click()
    await expect(previewElement).toHaveAttribute("class", "w-full p-8 sm:p-4")

    await inspectorPanel.getByRole("button", { name: "Remove Padding", exact: true }).click()
    await expect(previewElement).toHaveAttribute("class", "w-full sm:p-4")
  })

  test("supports keyboard and mouse autocomplete selection in Custom classes", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const { inspectorPanel, previewElement } = await openTextClassEditor(
      cms,
      cmsSeededPageKey,
      "Autocomplete preview",
    )

    await inspectorPanel.getByRole("button", { name: "Remove Padding", exact: true }).click()
    const combobox = inspectorPanel.getByRole("combobox", { name: "Custom classes", exact: true })
    const listbox = cms.getByRole("listbox", {
      name: "Tailwind class suggestions",
      exact: true,
    })

    await combobox.click()
    await combobox.fill("")
    await combobox.pressSequentially("bg-red-500")
    await expect(listbox).toBeVisible()
    await expect(listbox.getByRole("option", { name: /bg-red-500/u }).first()).toBeVisible()

    await combobox.press("Enter")
    await expect(combobox).toHaveValue("bg-red-500 ")
    await expect(previewElement).toHaveAttribute("class", "bg-red-500")

    await combobox.pressSequentially("text-white")
    await expect(listbox).toBeVisible()
    await listbox
      .getByRole("option", { name: /text-white/u })
      .first()
      .click()
    await expect(combobox).toHaveValue("bg-red-500 text-white ")
    await expect(previewElement).toHaveAttribute("class", "bg-red-500 text-white")
  })

  test("promotes supported classes from Custom classes on blur only", async ({
    cms,
    cmsSeededPageKey,
  }) => {
    const { inspectorPanel, previewElement } = await openTextClassEditor(
      cms,
      cmsSeededPageKey,
      "Blur promotion preview",
    )

    await inspectorPanel.getByRole("button", { name: "Remove Padding", exact: true }).click()
    const combobox = inspectorPanel.getByRole("combobox", { name: "Custom classes", exact: true })

    await combobox.click()
    await combobox.fill("flex p-6")
    await expect(
      inspectorPanel.getByRole("combobox", { name: "Value for Padding", exact: true }),
    ).toBeHidden()
    await expect(previewElement).toHaveAttribute("class", "flex p-6")

    await combobox.blur()
    await expect(
      inspectorPanel.getByRole("combobox", { name: "Value for Padding", exact: true }),
    ).toBeVisible()
    await expect(combobox).toHaveValue("flex")
    await expect(previewElement).toHaveAttribute("class", "flex p-6")
  })
})
