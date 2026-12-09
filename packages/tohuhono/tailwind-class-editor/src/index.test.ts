import { describe, expect, it } from "@dev/vitest"

import {
  applyCompletion,
  getAvailableRules,
  getCompletions,
  getTokenAtCursor,
  loadDesignSystem,
  parseClassName,
  promoteFreeform,
  removeEntry,
  serializeClassName,
  setFreeform,
  sortClasses,
  updateEntry,
  upsertEntry,
} from "./index"

describe("tailwind-class-editor", { tags: ["ai", "issue-434"] }, () => {
  describe("parseClassName and serializeClassName", () => {
    it("parses padding, width, height, and border rules into structured entries", () => {
      const parsed = parseClassName(
        "p-4 px-2 pt-[12px] w-1/2 h-screen border border-t-2 border-dashed rounded-lg rounded-tl-[10px]",
      )

      expect(parsed.freeform).toBe("")
      expect(parsed.entries).toEqual([
        { id: "p||", rule: "p", variants: {}, value: "4" },
        { id: "px||", rule: "px", variants: {}, value: "2" },
        { id: "pt||", rule: "pt", variants: {}, value: "[12px]" },
        { id: "w||", rule: "w", variants: {}, value: "1/2" },
        { id: "h||", rule: "h", variants: {}, value: "screen" },
        { id: "border||", rule: "border", variants: {}, value: "DEFAULT" },
        { id: "border-t||", rule: "border-t", variants: {}, value: "2" },
        { id: "border-style||", rule: "border-style", variants: {}, value: "dashed" },
        { id: "rounded||", rule: "rounded", variants: {}, value: "lg" },
        { id: "rounded-tl||", rule: "rounded-tl", variants: {}, value: "[10px]" },
      ])
    })

    it("keeps independent multi-side sub-rules intact without collapsing", () => {
      const parsed = parseClassName("p-4 pt-8 border border-b-4 rounded rounded-tr-none")

      expect(parsed.entries.map((entry) => `${entry.rule}:${entry.value}`)).toEqual([
        "p:4",
        "pt:8",
        "border:DEFAULT",
        "border-b:4",
        "rounded:DEFAULT",
        "rounded-tr:none",
      ])
      expect(serializeClassName(parsed, null)).toBe(
        "p-4 pt-8 border border-b-4 rounded rounded-tr-none",
      )
    })

    it("supports arbitrary values while keeping border colors in freeform", () => {
      const parsed = parseClassName(
        "p-[1.5rem] w-[320px] h-[calc(100vh-4rem)] border-[3px] border-red-500 border-[#ff0000] rounded-[12px]",
      )

      expect(parsed.entries.map((entry) => `${entry.rule}:${entry.value}`)).toEqual([
        "p:[1.5rem]",
        "w:[320px]",
        "h:[calc(100vh-4rem)]",
        "border:[3px]",
        "rounded:[12px]",
      ])
      expect(parsed.freeform).toBe("border-red-500 border-[#ff0000]")
    })

    it("parses single and stacked breakpoint and dark variants and serializes canonically", () => {
      const parsed = parseClassName("sm:p-4 dark:w-full md:dark:p-8 dark:lg:rounded-xl")

      expect(parsed.freeform).toBe("")
      expect(parsed.entries).toEqual([
        { id: "p|sm|", rule: "p", variants: { breakpoint: "sm" }, value: "4" },
        { id: "w||dark", rule: "w", variants: { dark: true }, value: "full" },
        { id: "p|md|dark", rule: "p", variants: { breakpoint: "md", dark: true }, value: "8" },
        {
          id: "rounded|lg|dark",
          rule: "rounded",
          variants: { breakpoint: "lg", dark: true },
          value: "xl",
        },
      ])

      expect(serializeClassName(parsed, null)).toBe(
        "sm:p-4 dark:w-full md:dark:p-8 lg:dark:rounded-xl",
      )
    })

    it("preserves unsupported utilities, unsupported variants, and conflicting duplicates verbatim in freeform", () => {
      const parsed = parseClassName(
        "custom-card flex hover:p-4 focus:border-2 max-md:p-2 @md:w-full [&>p]:p-4 !p-4 p-2 p-4 sm:dark:w-1/2 dark:sm:w-full h-10",
      )

      expect(parsed.entries).toEqual([{ id: "h||", rule: "h", variants: {}, value: "10" }])
      expect(parsed.freeform).toBe(
        "custom-card flex hover:p-4 focus:border-2 max-md:p-2 @md:w-full [&>p]:p-4 !p-4 p-2 p-4 sm:dark:w-1/2 dark:sm:w-full",
      )
    })
  })

  describe("state transitions", () => {
    it("updates existing (rule, variants) in place without duplicates", () => {
      let state = parseClassName("p-4 w-full")
      state = upsertEntry(state, { rule: "p", value: "8" })
      state = upsertEntry(state, { rule: "p", variants: { breakpoint: "md" }, value: "12px" })

      expect(state.entries).toEqual([
        { id: "p||", rule: "p", variants: {}, value: "8" },
        { id: "w||", rule: "w", variants: {}, value: "full" },
        { id: "p|md|", rule: "p", variants: { breakpoint: "md" }, value: "[12px]" },
      ])
    })

    it("merges cleanly when updating an entry's variants to match an existing entry", () => {
      let state = parseClassName("p-2 sm:p-4")
      state = updateEntry(state, "p|sm|", { variants: {}, value: "6" })

      expect(state.entries).toEqual([{ id: "p||", rule: "p", variants: {}, value: "6" }])
    })

    it("updates an entry's rule in place while preserving compatible values or falling back to default", () => {
      let state = parseClassName("p-4 w-full")
      state = updateEntry(state, "p||", { rule: "px" })
      expect(state.entries[0]).toEqual({ id: "px||", rule: "px", variants: {}, value: "4" })

      state = updateEntry(state, "px||", { rule: "border-style" })
      expect(state.entries[0]).toEqual({
        id: "border-style||",
        rule: "border-style",
        variants: {},
        value: "solid",
      })
    })

    it("removes an entry cleanly", () => {
      const state = removeEntry(parseClassName("p-4 w-full flex"), "p||")

      expect(state.entries).toEqual([{ id: "w||", rule: "w", variants: {}, value: "full" }])
      expect(state.freeform).toBe("flex")
    })

    it("omits active (rule, variants) combinations from getAvailableRules", () => {
      const state = parseClassName("p-4 sm:p-8")

      const baseIds = getAvailableRules(state.entries).map((rule) => rule.id)
      const smIds = getAvailableRules(state.entries, { breakpoint: "sm" }).map((rule) => rule.id)
      const mdIds = getAvailableRules(state.entries, { breakpoint: "md" }).map((rule) => rule.id)

      expect(baseIds).not.toContain("p")
      expect(baseIds).toContain("pt")
      expect(smIds).not.toContain("p")
      expect(mdIds).toContain("p")
    })

    it("defers freeform promotion until blur and keeps conflicting duplicates in freeform", () => {
      let state = parseClassName("p-2 flex")
      state = setFreeform(state, "flex p-6 dark:w-auto border-2 border-4")

      expect(state.entries).toEqual([{ id: "p||", rule: "p", variants: {}, value: "2" }])
      expect(state.freeform).toBe("flex p-6 dark:w-auto border-2 border-4")

      state = promoteFreeform(state)

      expect(state.entries).toEqual([
        { id: "p||", rule: "p", variants: {}, value: "6" },
        { id: "w||dark", rule: "w", variants: { dark: true }, value: "auto" },
      ])
      expect(state.freeform).toBe("flex border-2 border-4")
    })
  })

  describe("Tailwind v4 design system sorting and autocomplete", () => {
    it("sorts classes in canonical Tailwind v4 order with custom classes first", async () => {
      const designSystem = await loadDesignSystem()

      const sorted = sortClasses(["p-4", "flex", "w-full", "custom-card", "sm:p-8"], designSystem)
      expect(sorted).toEqual(["custom-card", "flex", "w-full", "p-4", "sm:p-8"])

      const state = parseClassName("sm:p-8 p-4 flex custom-card w-full")
      expect(serializeClassName(state, designSystem)).toBe("custom-card flex w-full p-4 sm:p-8")
    })

    it("provides cursor-aware utility and variant completions with CSS and color previews", async () => {
      const designSystem = await loadDesignSystem()

      const colorCompletions = getCompletions("flex bg-red-500", 15, { designSystem })
      const bgRed500 = colorCompletions.find((item) => item.label === "bg-red-500")
      expect(bgRed500).toBeDefined()
      expect(bgRed500?.kind).toBe("utility")
      expect(bgRed500?.css).toContain("background-color")
      expect(bgRed500?.color).toMatch(/^oklch\(/u)

      const variantCompletions = getCompletions("hov", 3, { designSystem })
      const hover = variantCompletions.find((item) => item.label === "hover:")
      expect(hover).toBeDefined()
      expect(hover?.kind).toBe("variant")
      expect(hover?.css).toContain(":hover")

      const stackedCompletions = getCompletions("sm:dark:p-4", 11, { designSystem })
      const stackedP4 = stackedCompletions.find((item) => item.label === "sm:dark:p-4")
      expect(stackedP4).toBeDefined()
      expect(stackedP4?.css).toContain("padding")
      expect(stackedCompletions.some((item) => item.label === "sm:dark:sm:")).toBe(false)
    })

    it("applies utility and variant completions at the active token range", () => {
      const utilityToken = getTokenAtCursor("flex bg-re items-center", 10)
      const afterUtility = applyCompletion("flex bg-re items-center", utilityToken, {
        insertText: "bg-red-500",
        kind: "utility",
      })
      expect(afterUtility).toEqual({
        value: "flex bg-red-500 items-center",
        cursor: 15,
      })

      const endToken = getTokenAtCursor("flex bg-re", 10)
      const afterEndUtility = applyCompletion("flex bg-re", endToken, {
        insertText: "bg-red-500",
        kind: "utility",
      })
      expect(afterEndUtility).toEqual({
        value: "flex bg-red-500 ",
        cursor: 16,
      })

      const variantToken = getTokenAtCursor("hov", 3)
      const afterVariant = applyCompletion("hov", variantToken, {
        insertText: "hover:",
        kind: "variant",
      })
      expect(afterVariant).toEqual({
        value: "hover:",
        cursor: 6,
      })
    })
  })
})
