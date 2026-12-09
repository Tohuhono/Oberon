import { getDesignSystem, type TailwindDesignSystem } from "./design-system"
import {
  formatVariantPrefix,
  getEntryKey,
  getRuleDefinition,
  normalizeRuleValue,
  normalizeVariants,
  parseTokenVariants,
  RULE_DEFINITIONS,
  type RuleDefinition,
  type RuleId,
  type RuleVariants,
} from "./rules"

export type StructuredEntry = {
  id: string
  rule: RuleId
  variants: RuleVariants
  value: string
}

export type EditorState = {
  entries: StructuredEntry[]
  freeform: string
}

function splitTokens(className: string): string[] {
  return className.trim().split(/\s+/u).filter(Boolean)
}

function matchSupportedToken(
  token: string,
): { id: string; rule: RuleId; variants: RuleVariants; value: string } | null {
  const parsed = parseTokenVariants(token)
  if (!parsed) {
    return null
  }

  for (const rule of RULE_DEFINITIONS) {
    const value = rule.matchUtility(parsed.utility)
    if (value !== null) {
      return {
        id: getEntryKey(rule.id, parsed.variants),
        rule: rule.id,
        variants: parsed.variants,
        value,
      }
    }
  }

  return null
}

export function formatEntry(entry: Pick<StructuredEntry, "rule" | "variants" | "value">): string {
  const rule = getRuleDefinition(entry.rule)
  return `${formatVariantPrefix(entry.variants)}${rule.formatUtility(entry.value)}`
}

export function parseClassName(className: string): EditorState {
  const tokens = splitTokens(className)
  const matched = tokens.map((token) => ({
    token,
    match: matchSupportedToken(token),
  }))

  const counts = new Map<string, number>()
  for (const item of matched) {
    if (item.match) {
      counts.set(item.match.id, (counts.get(item.match.id) ?? 0) + 1)
    }
  }

  const entries: StructuredEntry[] = []
  const freeformTokens: string[] = []

  for (const item of matched) {
    if (item.match && counts.get(item.match.id) === 1) {
      entries.push(item.match)
    } else {
      freeformTokens.push(item.token)
    }
  }

  return {
    entries,
    freeform: freeformTokens.join(" "),
  }
}

function compareOrder(a: bigint | null, b: bigint | null): number {
  if (a === b) {
    return 0
  }
  if (a === null) {
    return -1
  }
  if (b === null) {
    return 1
  }
  return a < b ? -1 : 1
}

export function sortClasses(
  classes: readonly string[],
  designSystem: TailwindDesignSystem | null = getDesignSystem(),
): string[] {
  if (classes.length <= 1 || !designSystem) {
    return [...classes]
  }

  const ordered = designSystem.getClassOrder([...classes])
  return ordered
    .map(([className, order], index) => ({ className, order, index }))
    .sort((a, b) => compareOrder(a.order, b.order) || a.index - b.index)
    .map((item) => item.className)
}

export function serializeClassName(
  state: Pick<EditorState, "entries" | "freeform">,
  designSystem: TailwindDesignSystem | null = getDesignSystem(),
): string {
  const tokens = [...state.entries.map(formatEntry), ...splitTokens(state.freeform)]
  return sortClasses(tokens, designSystem).join(" ")
}

export function upsertEntry(
  state: EditorState,
  input: { rule: RuleId; variants?: RuleVariants; value?: string },
): EditorState {
  const rule = getRuleDefinition(input.rule)
  const variants = normalizeVariants(input.variants)
  const id = getEntryKey(rule.id, variants)
  const value = normalizeRuleValue(rule, input.value ?? rule.defaultValue)

  const existingIndex = state.entries.findIndex((entry) => entry.id === id)
  if (existingIndex >= 0) {
    const entries = state.entries.slice()
    entries[existingIndex] = { id, rule: rule.id, variants, value }
    return { ...state, entries }
  }

  return {
    ...state,
    entries: [...state.entries, { id, rule: rule.id, variants, value }],
  }
}

export function updateEntry(
  state: EditorState,
  id: string,
  patch: { rule?: RuleId; variants?: RuleVariants; value?: string },
): EditorState {
  const index = state.entries.findIndex((entry) => entry.id === id)
  if (index < 0) {
    return state
  }

  const current = state.entries[index]
  if (!current) {
    return state
  }
  const nextRuleId = patch.rule ?? current.rule
  const rule = getRuleDefinition(nextRuleId)
  const variants = patch.variants ? normalizeVariants(patch.variants) : current.variants
  const nextId = getEntryKey(nextRuleId, variants)

  let value: string
  if (patch.value !== undefined) {
    value = normalizeRuleValue(rule, patch.value)
  } else if (nextRuleId === current.rule) {
    value = current.value
  } else {
    value =
      rule.matchUtility(rule.formatUtility(current.value)) === null
        ? rule.defaultValue
        : current.value
  }

  const updated: StructuredEntry = { id: nextId, rule: nextRuleId, variants, value }

  const collisionIndex =
    nextId === id ? -1 : state.entries.findIndex((entry) => entry.id === nextId)

  if (collisionIndex >= 0) {
    const entries = state.entries
      .map((entry, idx) => (idx === collisionIndex ? updated : entry))
      .filter((_, idx) => idx !== index)
    return { ...state, entries }
  }

  const entries = state.entries.slice()
  entries[index] = updated
  return { ...state, entries }
}

export function removeEntry(state: EditorState, id: string): EditorState {
  const entries = state.entries.filter((entry) => entry.id !== id)
  return entries.length === state.entries.length ? state : { ...state, entries }
}

export function setFreeform(state: EditorState, freeform: string): EditorState {
  return { ...state, freeform }
}

export function promoteFreeform(state: EditorState): EditorState {
  const parsed = parseClassName(state.freeform)
  let next: EditorState = {
    entries: state.entries,
    freeform: parsed.freeform,
  }

  for (const entry of parsed.entries) {
    next = upsertEntry(next, entry)
  }

  return next
}

export function getAvailableRules(
  entries: readonly StructuredEntry[],
  variants?: RuleVariants,
): RuleDefinition[] {
  const activeIds = new Set(entries.map((entry) => entry.id))
  return RULE_DEFINITIONS.filter((rule) => !activeIds.has(getEntryKey(rule.id, variants)))
}
