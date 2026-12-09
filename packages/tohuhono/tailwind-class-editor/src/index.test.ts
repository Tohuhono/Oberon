import { describe, expect, it, vi } from "@dev/vitest"

import { createClassNameEditor, formatClassName, isBreakpoint, isRuleId } from "./index"

describe("@tohuhono/tailwind-class-editor", { tags: ["ai"] }, () => {
  it("parses supported rules, preserves duplicate keys in freeform, and exposes view metadata", () => {
    const editor = createClassNameEditor({
      value: "p-4 sm:dark:p-[12px] border border-dashed rounded p-6 flex hover:p-8",
    })
    const snapshot = editor.getSnapshot()

    expect(snapshot.entries.map((entry) => entry.accessibleName)).toEqual([
      "sm:dark:Padding",
      "Border Width",
      "Border Style",
      "Border Radius",
    ])
    expect(snapshot.entries[0]).toMatchObject({
      rule: "p",
      label: "Padding",
      value: "[12px]",
      valueLabel: "custom",
      isCustomValue: true,
      customValue: "12px",
      allowCustomValue: true,
      modifiers: [
        { type: "breakpoint", label: "Breakpoint", value: "sm" },
        { type: "dark", label: "Dark only" },
      ],
      availableModifiers: [],
    })
    expect(snapshot.entries[1]).toMatchObject({
      rule: "border",
      value: "DEFAULT",
      valueLabel: "default",
      isCustomValue: false,
      availableModifiers: [
        { type: "breakpoint", label: "Breakpoint" },
        { type: "dark", label: "Dark only" },
      ],
    })
    expect(snapshot.freeform).toBe("p-4 p-6 flex hover:p-8")

    expect(editor.catalog.ruleGroups.map((group) => group.label)).toEqual([
      "Padding",
      "Width",
      "Height",
      "Border",
    ])
    expect(editor.catalog.breakpoints).toEqual(["sm", "md", "lg", "xl", "2xl"])
    expect(isRuleId("p")).toBe(true)
    expect(isRuleId("unknown")).toBe(false)
    expect(isBreakpoint("md")).toBe(true)
    expect(isBreakpoint("hover")).toBe(false)

    editor.dispose()
  })

  it("allocates the next unused modifier slot when adding a rule and preserves display order", async () => {
    const onChange = vi.fn()
    const editor = createClassNameEditor({ value: "p-4", onChange })

    editor.addRule("p")
    editor.addRule("w")

    expect(editor.getSnapshot().entries.map((entry) => entry.accessibleName)).toEqual([
      "Padding",
      "sm:Padding",
      "Width",
    ])

    await editor.flush()
    expect(onChange).toHaveBeenLastCalledWith("w-full p-4 sm:p-4")

    // Display order remains Padding, sm:Padding, Width even after canonical sort echo
    editor.sync({ value: "w-full p-4 sm:p-4", onChange })
    expect(editor.getSnapshot().entries.map((entry) => entry.accessibleName)).toEqual([
      "Padding",
      "sm:Padding",
      "Width",
    ])

    editor.dispose()
  })

  it("updates rules in place, wraps arbitrary values, resets empty values, and resolves collisions", async () => {
    const onChange = vi.fn()
    const editor = createClassNameEditor({ value: "p-4 sm:p-8 w-full", onChange })
    const [basePadding, smPadding] = editor.getSnapshot().entries
    expect(basePadding).toBeDefined()
    expect(smPadding).toBeDefined()

    editor.updateRule(basePadding!.id, { value: "12px" })
    expect(editor.getSnapshot().entries[0]).toMatchObject({
      value: "[12px]",
      isCustomValue: true,
      customValue: "12px",
    })

    editor.updateRule(basePadding!.id, { value: "   " })
    expect(editor.getSnapshot().entries[0]).toMatchObject({
      value: "4",
      isCustomValue: false,
    })

    // Colliding sm:Padding onto base Padding replaces base Padding and removes the duplicate slot
    editor.updateRule(smPadding!.id, { modifiers: [] })
    expect(
      editor.getSnapshot().entries.map((entry) => [entry.accessibleName, entry.value]),
    ).toEqual([
      ["Padding", "8"],
      ["Width", "full"],
    ])

    editor.removeRule(editor.getSnapshot().entries[0]!.id)
    editor.removeRule("non-existent-id")
    await editor.flush()
    expect(onChange).toHaveBeenLastCalledWith("w-full")

    editor.dispose()
  })

  it("buffers typed rules while freeform is focused and promotes them on blur", async () => {
    const onChange = vi.fn()
    const editor = createClassNameEditor({ value: "flex", onChange })

    editor.focusFreeform()
    editor.setFreeform("flex p-6 w-1/2", 14)

    expect(editor.getSnapshot().isFreeformFocused).toBe(true)
    expect(editor.getSnapshot().entries).toHaveLength(0)
    expect(editor.getSnapshot().freeform).toBe("flex p-6 w-1/2")

    await editor.flush()
    expect(onChange).toHaveBeenLastCalledWith("flex w-1/2 p-6")

    // Controlled echo of emitted value preserves the focused freeform draft
    editor.sync({ value: "flex w-1/2 p-6", onChange })
    expect(editor.getSnapshot().entries).toHaveLength(0)
    expect(editor.getSnapshot().freeform).toBe("flex p-6 w-1/2")

    editor.blurFreeform()
    await editor.flush()
    expect(editor.getSnapshot().isFreeformFocused).toBe(false)
    expect(editor.getSnapshot().entries.map((entry) => entry.rule)).toEqual(["p", "w"])
    expect(editor.getSnapshot().freeform).toBe("flex")
    expect(onChange).toHaveBeenLastCalledWith("flex w-1/2 p-6")

    editor.dispose()
  })

  it("resets draft and re-parses when sync receives an external value change", () => {
    const editor = createClassNameEditor({ value: "p-4" })
    editor.focusFreeform()
    editor.setFreeform("flex", 4)

    editor.sync({ value: "w-1/2 text-sm" })
    const snapshot = editor.getSnapshot()

    expect(snapshot.isFreeformFocused).toBe(false)
    expect(snapshot.entries.map((entry) => entry.rule)).toEqual(["w"])
    expect(snapshot.freeform).toBe("text-sm")

    editor.dispose()
  })

  it("fetches completions asynchronously, supports navigation/dismissal, and applies utility and variant items", async () => {
    const onChange = vi.fn()
    const editor = createClassNameEditor({ value: "", onChange, completionLimit: 10 })

    editor.focusFreeform()
    editor.setFreeform("bg-r", 4)
    editor.setFreeform("bg-red-5", 8)
    await editor.flush()

    const openState = editor.getSnapshot().autocomplete
    expect(openState.isOpen).toBe(true)
    expect(openState.items.length).toBeGreaterThan(1)
    const red500 = openState.items.find((item) => item.label === "bg-red-500")
    expect(red500).toMatchObject({
      label: "bg-red-500",
      kind: "utility",
    })
    expect(red500?.css).toContain("background-color")
    expect(red500?.color).toBeTruthy()

    editor.navigateCompletions("next")
    expect(editor.getSnapshot().autocomplete.activeIndex).toBe(1)
    editor.navigateCompletions("prev")
    expect(editor.getSnapshot().autocomplete.activeIndex).toBe(0)

    editor.dismissCompletions()
    expect(editor.getSnapshot().autocomplete.isOpen).toBe(false)

    // Typing a new token re-opens completions
    editor.setFreeform("hov", 3)
    await editor.flush()
    const variantItems = editor.getSnapshot().autocomplete.items
    const hoverIndex = variantItems.findIndex((item) => item.label === "hover:")
    expect(hoverIndex).toBeGreaterThanOrEqual(0)

    // Accepting a variant keeps cursor right after ":" and chains into utility suggestions
    const appliedVariant = editor.acceptCompletion(hoverIndex)
    expect(appliedVariant).toEqual({ value: "hover:", cursor: 6 })
    await editor.flush()
    expect(editor.getSnapshot().autocomplete.isOpen).toBe(true)
    expect(
      editor.getSnapshot().autocomplete.items.every((item) => item.label.startsWith("hover:")),
    ).toBe(true)

    // Accepting a utility appends a trailing space and closes autocomplete
    const appliedUtility = editor.acceptCompletion(0)
    expect(appliedUtility?.value.endsWith(" ")).toBe(true)
    expect(editor.getSnapshot().autocomplete.isOpen).toBe(false)

    editor.dispose()
  })

  it("closes autocomplete when disabled and ignores mutations after dispose", async () => {
    const listener = vi.fn()
    const editor = createClassNameEditor({ value: "" })
    editor.subscribe(listener)

    editor.focusFreeform()
    editor.setFreeform("flex", 4)
    await editor.flush()
    expect(editor.getSnapshot().autocomplete.isOpen).toBe(true)

    editor.sync({ value: "", disabled: true })
    expect(editor.getSnapshot().autocomplete.isOpen).toBe(false)

    const callCountBeforeDispose = listener.mock.calls.length
    editor.dispose()
    editor.addRule("p")
    await editor.flush()
    expect(listener).toHaveBeenCalledTimes(callCountBeforeDispose)
  })

  it("formats class strings in canonical Tailwind v4 order via formatClassName", async () => {
    expect(await formatClassName("  p-4   flex   w-full  ")).toBe("flex w-full p-4")
    expect(await formatClassName("  ")).toBe("")
    expect(await formatClassName("flex")).toBe("flex")
  })
})
