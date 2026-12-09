import { expect, test } from "@dev/playwright/helpers/fixtures"

test.describe("Tailwind class editor", { tag: ["@cms", "@playground"] }, () => {
  test("adds, edits, overrides, and removes structured rules", async ({ page }) => {
    await page.goto("/tailwind-class-editor")

    await page.getByRole("button", { name: "Empty", exact: true }).click()
    const output = page.locator("pre")
    await expect(output).toHaveText("(empty)")

    await page.getByRole("combobox", { name: "Rule for new rule", exact: true }).click()
    await page.getByRole("option", { name: "Padding", exact: true }).click()
    await expect(output).toHaveText("p-4")

    await page.getByRole("combobox", { name: "Value for Padding", exact: true }).click()
    await page.getByRole("option", { name: "8", exact: true }).click()
    await expect(output).toHaveText("p-8")

    await page.getByRole("combobox", { name: "Rule for new rule", exact: true }).click()
    await page.getByRole("option", { name: "Padding", exact: true }).click()
    await expect(output).toHaveText("p-8 sm:p-4")

    await page.getByRole("button", { name: "Remove Padding", exact: true }).click()
    await expect(output).toHaveText("sm:p-4")
  })

  test("supports keyboard and mouse autocomplete selection in Custom classes", async ({ page }) => {
    await page.goto("/tailwind-class-editor")
    await page.getByRole("button", { name: "Empty", exact: true }).click()

    const combobox = page.getByRole("combobox", { name: "Custom classes", exact: true })
    const listbox = page.getByRole("listbox", { name: "Tailwind class suggestions", exact: true })
    const output = page.locator("pre")

    await combobox.click()
    await combobox.pressSequentially("bg-red-500")
    await expect(listbox).toBeVisible()
    await expect(listbox.getByRole("option", { name: /bg-red-500/u }).first()).toBeVisible()

    await combobox.press("Enter")
    await expect(combobox).toHaveValue("bg-red-500 ")
    await expect(output).toContainText("bg-red-500")

    await combobox.pressSequentially("text-white")
    await expect(listbox).toBeVisible()
    await listbox
      .getByRole("option", { name: /text-white/u })
      .first()
      .click()
    await expect(combobox).toHaveValue("bg-red-500 text-white ")
    await expect(output).toContainText("text-white")
  })

  test("promotes supported classes from Custom classes on blur only", async ({ page }) => {
    await page.goto("/tailwind-class-editor")
    await page.getByRole("button", { name: "Empty", exact: true }).click()

    const combobox = page.getByRole("combobox", { name: "Custom classes", exact: true })
    const output = page.locator("pre")

    await combobox.click()
    await combobox.fill("flex p-6")
    await expect(
      page.getByRole("combobox", { name: "Value for Padding", exact: true }),
    ).toBeHidden()
    await expect(output).toHaveText("flex p-6")

    await combobox.blur()
    await expect(
      page.getByRole("combobox", { name: "Value for Padding", exact: true }),
    ).toBeVisible()
    await expect(combobox).toHaveValue("flex")
    await expect(output).toHaveText("flex p-6")
  })
})
