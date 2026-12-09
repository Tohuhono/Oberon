import {
  applyCompletion,
  getCompletions,
  getTokenAtCursor,
  type ActiveToken,
  type CompletionItem,
} from "./autocomplete"
import { loadDesignSystem } from "./design-system"
import {
  parseClassName,
  promoteFreeform,
  removeEntry,
  serializeClassName,
  serializeRaw,
  setFreeform,
  sortClasses,
  splitTokens,
  updateEntry,
  upsertEntry,
  type EditorState as ParsedState,
  type StructuredEntry,
} from "./parser"
import {
  BREAKPOINTS,
  formatVariantPrefix,
  getEntryKey,
  getRuleDefinition,
  normalizeVariants,
  RULE_DEFINITIONS,
  type Breakpoint,
  type RuleGroup,
  type RuleId,
  type RuleVariants,
} from "./rules"

export type ModifierType = "breakpoint" | "dark"

export type Modifier =
  | { readonly type: "breakpoint"; readonly value: Breakpoint }
  | { readonly type: "dark" }

export type ModifierOption = {
  readonly type: ModifierType
  readonly label: string
}

export type ModifierView =
  | {
      readonly type: "breakpoint"
      readonly label: string
      readonly value: Breakpoint
      readonly availableTypes: readonly ModifierOption[]
    }
  | {
      readonly type: "dark"
      readonly label: string
      readonly availableTypes: readonly ModifierOption[]
    }

export type PresetOption = {
  readonly value: string
  readonly label: string
}

export type EntryView = {
  readonly id: string
  readonly rule: RuleId
  readonly label: string
  readonly accessibleName: string
  readonly value: string
  readonly defaultValue: string
  readonly valueLabel: string
  readonly isCustomValue: boolean
  readonly customValue: string
  readonly allowCustomValue: boolean
  readonly presets: readonly PresetOption[]
  readonly modifiers: readonly ModifierView[]
  readonly availableModifiers: readonly ModifierOption[]
}

export type AutocompleteView = {
  readonly isOpen: boolean
  readonly activeIndex: number
  readonly activeToken: ActiveToken
  readonly items: readonly CompletionItem[]
}

export type EditorSnapshot = {
  readonly entries: readonly EntryView[]
  readonly freeform: string
  readonly isFreeformFocused: boolean
  readonly autocomplete: AutocompleteView
}

export type RuleCatalogGroup = {
  readonly group: RuleGroup
  readonly label: string
  readonly rules: readonly { readonly id: RuleId; readonly label: string }[]
}

export type EditorCatalog = {
  readonly ruleGroups: readonly RuleCatalogGroup[]
  readonly breakpoints: readonly Breakpoint[]
  readonly modifierTypes: readonly ModifierOption[]
}

export type ClassNameEditorOptions = {
  value: string
  onChange?: (value: string) => void
  disabled?: boolean
  completionLimit?: number
}

export type AddRuleOptions = {
  value?: string
  modifiers?: readonly Modifier[]
}

export type RulePatch = {
  rule?: RuleId
  value?: string
  modifiers?: readonly Modifier[]
}

export type AppliedCompletion = {
  readonly value: string
  readonly cursor: number
}

export type ClassNameEditor = {
  readonly catalog: EditorCatalog
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => EditorSnapshot
  readonly sync: (options: ClassNameEditorOptions) => void
  readonly dispose: () => void
  readonly flush: () => Promise<void>
  readonly addRule: (rule: RuleId, options?: AddRuleOptions) => void
  readonly updateRule: (id: string, patch: RulePatch) => void
  readonly removeRule: (id: string) => void
  readonly focusFreeform: () => void
  readonly blurFreeform: () => void
  readonly setFreeform: (text: string, cursor?: number) => void
  readonly setFreeformCursor: (cursor: number) => void
  readonly navigateCompletions: (direction: "next" | "prev") => void
  readonly highlightCompletion: (index: number) => void
  readonly acceptCompletion: (index?: number) => AppliedCompletion | null
  readonly dismissCompletions: () => void
}

const MODIFIER_TYPE_LABELS: Record<ModifierType, string> = {
  breakpoint: "Breakpoint",
  dark: "Dark only",
}

const ALL_MODIFIER_OPTIONS: readonly ModifierOption[] = [
  { type: "breakpoint", label: MODIFIER_TYPE_LABELS.breakpoint },
  { type: "dark", label: MODIFIER_TYPE_LABELS.dark },
]

const GROUP_LABELS: Record<RuleGroup, string> = {
  padding: "Padding",
  width: "Width",
  height: "Height",
  border: "Border",
}

const GROUP_ORDER: readonly RuleGroup[] = ["padding", "width", "height", "border"]

const EDITOR_CATALOG: EditorCatalog = {
  ruleGroups: GROUP_ORDER.map((group) => ({
    group,
    label: GROUP_LABELS[group],
    rules: RULE_DEFINITIONS.filter((item) => item.group === group).map((item) => ({
      id: item.id,
      label: item.label,
    })),
  })).filter((section) => section.rules.length > 0),
  breakpoints: BREAKPOINTS,
  modifierTypes: ALL_MODIFIER_OPTIONS,
}

const CANDIDATE_VARIANTS: readonly RuleVariants[] = [
  {},
  ...BREAKPOINTS.map((breakpoint) => ({ breakpoint })),
  { dark: true },
  ...BREAKPOINTS.map((breakpoint) => ({ breakpoint, dark: true })),
]

function formatPresetLabel(value: string) {
  return value === "DEFAULT" ? "default" : value
}

function stripBrackets(value: string) {
  return value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value
}

function variantsToModifiers(variants: RuleVariants): Modifier[] {
  const modifiers: Modifier[] = []
  if (variants.breakpoint) {
    modifiers.push({ type: "breakpoint", value: variants.breakpoint })
  }
  if (variants.dark) {
    modifiers.push({ type: "dark" })
  }
  return modifiers
}

function modifiersToVariants(modifiers: readonly Modifier[]): RuleVariants {
  const variants: RuleVariants = {}
  for (const modifier of modifiers) {
    if (modifier.type === "dark") {
      variants.dark = true
    } else {
      variants.breakpoint = modifier.value
    }
  }
  return variants
}

function getAvailableModifierOptions(otherModifiers: readonly Modifier[]): ModifierOption[] {
  const used = new Set(otherModifiers.map((modifier) => modifier.type))
  return ALL_MODIFIER_OPTIONS.filter((option) => !used.has(option.type))
}

function findNextVariantsForRule(
  ruleId: RuleId,
  entries: readonly StructuredEntry[],
): RuleVariants {
  const activeIds = new Set(entries.map((entry) => entry.id))
  return CANDIDATE_VARIANTS.find((variants) => !activeIds.has(getEntryKey(ruleId, variants))) ?? {}
}

function reconcileEntryOrder(prev: readonly string[], currentIds: readonly string[]): string[] {
  const next = prev.filter((id) => currentIds.includes(id))
  for (const id of currentIds) {
    if (!next.includes(id)) {
      next.push(id)
    }
  }
  return next
}

function orderEntries(
  entries: StructuredEntry[],
  preferredOrder: readonly string[],
): StructuredEntry[] {
  if (entries.length <= 1 || preferredOrder.length === 0) {
    return entries
  }

  const orderIndex = new Map(preferredOrder.map((id, index) => [id, index]))
  return entries
    .map((entry, fallbackIndex) => ({
      entry,
      rank: orderIndex.get(entry.id) ?? preferredOrder.length + fallbackIndex,
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.entry)
}

function toEntryView(entry: StructuredEntry): EntryView {
  const rule = getRuleDefinition(entry.rule)
  const activeValue = entry.value || rule.defaultValue
  const isPreset = rule.presets.includes(activeValue)
  const isCustomValue = rule.allowArbitrary && !isPreset
  const rawModifiers = variantsToModifiers(entry.variants)

  const modifiers: ModifierView[] = rawModifiers.map((modifier, index) => {
    const others = rawModifiers.filter((_, i) => i !== index)
    const availableTypes = getAvailableModifierOptions(others)
    if (modifier.type === "breakpoint") {
      return {
        type: "breakpoint",
        label: MODIFIER_TYPE_LABELS.breakpoint,
        value: modifier.value,
        availableTypes,
      }
    }
    return {
      type: "dark",
      label: MODIFIER_TYPE_LABELS.dark,
      availableTypes,
    }
  })

  return {
    id: entry.id,
    rule: entry.rule,
    label: rule.label,
    accessibleName: `${formatVariantPrefix(entry.variants)}${rule.label}`,
    value: activeValue,
    defaultValue: rule.defaultValue,
    valueLabel: isCustomValue ? "custom" : formatPresetLabel(activeValue),
    isCustomValue,
    customValue: stripBrackets(activeValue),
    allowCustomValue: rule.allowArbitrary,
    presets: rule.presets.map((preset) => ({
      value: preset,
      label: formatPresetLabel(preset),
    })),
    modifiers,
    availableModifiers: getAvailableModifierOptions(rawModifiers),
  }
}

export async function formatClassName(className: string): Promise<string> {
  const tokens = splitTokens(className)
  if (tokens.length <= 1) {
    return tokens.join(" ")
  }
  const designSystem = await loadDesignSystem()
  return sortClasses(tokens, designSystem).join(" ")
}

export function createClassNameEditor(initialOptions: ClassNameEditorOptions): ClassNameEditor {
  let onChange = initialOptions.onChange
  let disabled = Boolean(initialOptions.disabled)
  let completionLimit = initialOptions.completionLimit ?? 25
  let lastSyncedValue = initialOptions.value
  let lastEmittedValue = initialOptions.value

  let rawState: ParsedState = parseClassName(initialOptions.value)
  let entryOrder: string[] = rawState.entries.map((entry) => entry.id)
  let isFreeformFocused = false
  let cursor = 0
  let completions: CompletionItem[] = []
  let activeIndex = 0
  let dismissedTokenKey: string | null = null

  let disposed = false
  let emitGeneration = 0
  let completionGeneration = 0
  const pending = new Set<Promise<unknown>>()
  const listeners = new Set<() => void>()

  function getOrderedState(): ParsedState {
    return {
      entries: orderEntries(rawState.entries, entryOrder),
      freeform: rawState.freeform,
    }
  }

  function buildSnapshot(): EditorSnapshot {
    const ordered = getOrderedState()
    const activeToken = getTokenAtCursor(ordered.freeform, cursor)
    const tokenKey = `${activeToken.start}:${activeToken.token}`
    const isOpen =
      !disabled && isFreeformFocused && completions.length > 0 && dismissedTokenKey !== tokenKey
    const clampedIndex =
      completions.length > 0 ? Math.max(0, Math.min(activeIndex, completions.length - 1)) : 0

    return {
      entries: ordered.entries.map(toEntryView),
      freeform: ordered.freeform,
      isFreeformFocused,
      autocomplete: {
        isOpen,
        activeIndex: clampedIndex,
        activeToken,
        items: isOpen ? completions : [],
      },
    }
  }

  let snapshot: EditorSnapshot = buildSnapshot()

  function notify() {
    snapshot = buildSnapshot()
    for (const listener of listeners) {
      listener()
    }
  }

  function track(promise: Promise<unknown>) {
    pending.add(promise)
    void promise.finally(() => {
      pending.delete(promise)
    })
  }

  function emit(nextState: ParsedState) {
    const generation = ++emitGeneration
    const promise = loadDesignSystem()
      .then((designSystem) => {
        if (disposed || generation !== emitGeneration) {
          return
        }
        const serialized = serializeClassName(nextState, designSystem)
        if (serialized !== lastEmittedValue) {
          lastEmittedValue = serialized
          onChange?.(serialized)
        }
      })
      .catch(() => {
        if (disposed || generation !== emitGeneration) {
          return
        }
        const fallback = serializeRaw(nextState)
        if (fallback !== lastEmittedValue) {
          lastEmittedValue = fallback
          onChange?.(fallback)
        }
      })

    track(promise)
  }

  function refreshCompletions() {
    const generation = ++completionGeneration
    if (disabled || !isFreeformFocused) {
      if (completions.length > 0) {
        completions = []
        activeIndex = 0
      }
      return
    }

    const text = rawState.freeform
    const currentCursor = cursor
    const activeToken = getTokenAtCursor(text, currentCursor)
    if (!activeToken.query && !activeToken.variantPrefix) {
      completions = []
      activeIndex = 0
      return
    }

    const limit = completionLimit
    const promise = loadDesignSystem()
      .then((designSystem) => {
        if (disposed || generation !== completionGeneration) {
          return
        }
        completions = getCompletions(text, currentCursor, designSystem, limit)
        activeIndex = completions.length > 0 ? Math.min(activeIndex, completions.length - 1) : 0
        notify()
      })
      .catch(() => {
        if (disposed || generation !== completionGeneration) {
          return
        }
        if (completions.length > 0) {
          completions = []
          activeIndex = 0
          notify()
        }
      })

    track(promise)
  }

  return {
    catalog: EDITOR_CATALOG,

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot() {
      return snapshot
    },

    sync(nextOptions) {
      if (disposed) {
        return
      }

      onChange = nextOptions.onChange
      completionLimit = nextOptions.completionLimit ?? 25
      const nextDisabled = Boolean(nextOptions.disabled)
      const disabledChanged = nextDisabled !== disabled
      disabled = nextDisabled

      if (nextOptions.value !== lastSyncedValue) {
        lastSyncedValue = nextOptions.value
        if (nextOptions.value !== lastEmittedValue) {
          emitGeneration++
          completionGeneration++
          rawState = parseClassName(nextOptions.value)
          entryOrder = reconcileEntryOrder(
            entryOrder,
            rawState.entries.map((entry) => entry.id),
          )
          lastEmittedValue = nextOptions.value
          isFreeformFocused = false
          completions = []
          activeIndex = 0
          dismissedTokenKey = null
          notify()
          return
        }
      }

      if (disabledChanged) {
        if (disabled) {
          completionGeneration++
          completions = []
          activeIndex = 0
          notify()
        } else if (isFreeformFocused) {
          refreshCompletions()
          notify()
        }
      }
    },

    dispose() {
      disposed = true
      emitGeneration++
      completionGeneration++
      listeners.clear()
    },

    async flush() {
      while (pending.size > 0) {
        await Promise.all(pending)
      }
    },

    addRule(rule, options) {
      if (disposed) {
        return
      }
      const ordered = getOrderedState()
      const variants = options?.modifiers
        ? normalizeVariants(modifiersToVariants(options.modifiers))
        : findNextVariantsForRule(rule, ordered.entries)
      const nextId = getEntryKey(rule, variants)
      const baseOrder = reconcileEntryOrder(
        entryOrder,
        ordered.entries.map((entry) => entry.id),
      )
      entryOrder = baseOrder.includes(nextId) ? baseOrder : [...baseOrder, nextId]
      rawState = upsertEntry(ordered, { rule, variants, value: options?.value })
      notify()
      emit(getOrderedState())
    },

    updateRule(id, patch) {
      if (disposed) {
        return
      }
      const ordered = getOrderedState()
      const current = ordered.entries.find((entry) => entry.id === id)
      if (!current) {
        return
      }

      const nextRule = patch.rule ?? current.rule
      const nextVariants = patch.modifiers
        ? normalizeVariants(modifiersToVariants(patch.modifiers))
        : current.variants
      const nextId = getEntryKey(nextRule, nextVariants)

      if (nextId !== id) {
        const baseOrder = reconcileEntryOrder(
          entryOrder,
          ordered.entries.map((entry) => entry.id),
        )
        entryOrder = baseOrder.includes(nextId)
          ? baseOrder.filter((item) => item !== id)
          : baseOrder.map((item) => (item === id ? nextId : item))
      }

      const normalizedValue =
        patch.value !== undefined && patch.value.trim() === ""
          ? getRuleDefinition(nextRule).defaultValue
          : patch.value

      rawState = updateEntry(ordered, id, {
        rule: patch.rule,
        variants: patch.modifiers ? nextVariants : undefined,
        value: normalizedValue,
      })
      notify()
      emit(getOrderedState())
    },

    removeRule(id) {
      if (disposed) {
        return
      }
      const ordered = getOrderedState()
      const nextState = removeEntry(ordered, id)
      if (nextState === ordered) {
        return
      }
      entryOrder = entryOrder.filter((item) => item !== id)
      rawState = nextState
      notify()
      emit(getOrderedState())
    },

    focusFreeform() {
      if (disposed) {
        return
      }
      isFreeformFocused = true
      dismissedTokenKey = null
      refreshCompletions()
      notify()
    },

    blurFreeform() {
      if (disposed) {
        return
      }
      isFreeformFocused = false
      dismissedTokenKey = null
      completionGeneration++
      completions = []
      activeIndex = 0
      const promoted = promoteFreeform(getOrderedState())
      entryOrder = reconcileEntryOrder(
        entryOrder,
        promoted.entries.map((entry) => entry.id),
      )
      rawState = promoted
      notify()
      emit(getOrderedState())
    },

    setFreeform(text, nextCursor) {
      if (disposed) {
        return
      }
      const prevToken = getTokenAtCursor(rawState.freeform, cursor)
      const prevTokenKey = `${prevToken.start}:${prevToken.token}`
      if (nextCursor !== undefined) {
        cursor = nextCursor
      }
      dismissedTokenKey = null
      rawState = setFreeform(getOrderedState(), text)
      const nextToken = getTokenAtCursor(rawState.freeform, cursor)
      const nextTokenKey = `${nextToken.start}:${nextToken.token}`
      if (nextTokenKey !== prevTokenKey) {
        activeIndex = 0
      }
      refreshCompletions()
      notify()
      emit(getOrderedState())
    },

    setFreeformCursor(nextCursor) {
      if (disposed || nextCursor === cursor) {
        return
      }
      const prevToken = getTokenAtCursor(rawState.freeform, cursor)
      const prevTokenKey = `${prevToken.start}:${prevToken.token}`
      cursor = nextCursor
      const nextToken = getTokenAtCursor(rawState.freeform, cursor)
      const nextTokenKey = `${nextToken.start}:${nextToken.token}`
      if (nextTokenKey !== prevTokenKey) {
        activeIndex = 0
        refreshCompletions()
      }
      notify()
    },

    navigateCompletions(direction) {
      if (disposed || !snapshot.autocomplete.isOpen) {
        return
      }
      const count = snapshot.autocomplete.items.length
      activeIndex =
        direction === "next"
          ? (snapshot.autocomplete.activeIndex + 1) % count
          : (snapshot.autocomplete.activeIndex - 1 + count) % count
      notify()
    },

    highlightCompletion(index) {
      if (disposed || !snapshot.autocomplete.isOpen) {
        return
      }
      const clamped = Math.max(0, Math.min(index, snapshot.autocomplete.items.length - 1))
      if (clamped === snapshot.autocomplete.activeIndex) {
        return
      }
      activeIndex = clamped
      notify()
    },

    acceptCompletion(index) {
      if (disposed || !snapshot.autocomplete.isOpen) {
        return null
      }
      const item = snapshot.autocomplete.items[index ?? snapshot.autocomplete.activeIndex]
      if (!item) {
        return null
      }
      const applied = applyCompletion(rawState.freeform, snapshot.autocomplete.activeToken, item)
      cursor = applied.cursor
      dismissedTokenKey = null
      activeIndex = 0
      completions = []
      rawState = setFreeform(getOrderedState(), applied.value)
      if (item.kind === "variant") {
        refreshCompletions()
      } else {
        completionGeneration++
      }
      notify()
      emit(getOrderedState())
      return applied
    },

    dismissCompletions() {
      if (disposed || !snapshot.autocomplete.isOpen) {
        return
      }
      const { activeToken } = snapshot.autocomplete
      dismissedTokenKey = `${activeToken.start}:${activeToken.token}`
      notify()
    },
  }
}
