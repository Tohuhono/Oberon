"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  applyCompletion,
  getCompletions,
  getTokenAtCursor,
  type ActiveToken,
  type CompletionItem,
} from "./autocomplete"
import { getDesignSystem, loadDesignSystem, type TailwindDesignSystem } from "./design-system"
import {
  getAvailableRules,
  parseClassName,
  promoteFreeform,
  removeEntry,
  serializeClassName,
  setFreeform,
  updateEntry,
  upsertEntry,
  type EditorState,
  type StructuredEntry,
} from "./parser"
import {
  getEntryKey,
  normalizeVariants,
  type RuleDefinition,
  type RuleId,
  type RuleVariants,
} from "./rules"

export type UseClassNameEditorOptions = {
  value: string
  onChange: (value: string) => void
  completionLimit?: number
}

export type UseClassNameEditorResult = {
  entries: StructuredEntry[]
  freeform: string
  isDesignSystemReady: boolean
  completions: CompletionItem[]
  activeToken: ActiveToken
  addEntry: (input: { rule: RuleId; variants?: RuleVariants; value?: string }) => void
  updateEntry: (
    id: string,
    patch: { rule?: RuleId; variants?: RuleVariants; value?: string },
  ) => void
  removeEntry: (id: string) => void
  setFreeform: (text: string, cursor?: number) => void
  setFreeformCursor: (cursor: number) => void
  handleFreeformFocus: () => void
  handleFreeformBlur: () => void
  selectCompletion: (item: CompletionItem) => { value: string; cursor: number }
  getAvailableRules: (variants?: RuleVariants) => RuleDefinition[]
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

export function useClassNameEditor({
  value,
  onChange,
  completionLimit = 25,
}: UseClassNameEditorOptions): UseClassNameEditorResult {
  const [designSystem, setDesignSystem] = useState<TailwindDesignSystem | null>(() =>
    getDesignSystem(),
  )
  const [draft, setDraft] = useState<{ emittedValue: string; state: EditorState } | null>(null)
  const [entryOrder, setEntryOrder] = useState<string[]>(() =>
    parseClassName(value).entries.map((entry) => entry.id),
  )
  const [cursor, setCursor] = useState(0)

  const parsedValue = useMemo(() => parseClassName(value), [value])
  const isFreeformFocused = draft !== null && draft.emittedValue === value
  const rawState: EditorState = isFreeformFocused ? draft.state : parsedValue

  const entries = useMemo(
    () => orderEntries(rawState.entries, entryOrder),
    [rawState.entries, entryOrder],
  )
  const state: EditorState = useMemo(
    () => ({ entries, freeform: rawState.freeform }),
    [entries, rawState.freeform],
  )

  useEffect(() => {
    if (designSystem) {
      return
    }
    let cancelled = false
    void loadDesignSystem().then((loaded) => {
      if (!cancelled) {
        setDesignSystem(loaded)
      }
    })
    return () => {
      cancelled = true
    }
  }, [designSystem])

  const emit = useCallback(
    (nextState: EditorState, keepDraft: boolean) => {
      const serialized = serializeClassName(nextState, designSystem)
      setDraft(keepDraft ? { emittedValue: serialized, state: nextState } : null)
      if (serialized !== value) {
        onChange(serialized)
      }
    },
    [designSystem, onChange, value],
  )

  const addEntryAction = useCallback(
    (input: { rule: RuleId; variants?: RuleVariants; value?: string }) => {
      const nextId = getEntryKey(input.rule, normalizeVariants(input.variants))
      setEntryOrder((prev) => {
        const currentIds = state.entries.map((entry) => entry.id)
        const base = prev.filter((id) => currentIds.includes(id))
        for (const id of currentIds) {
          if (!base.includes(id)) {
            base.push(id)
          }
        }
        return base.includes(nextId) ? base : [...base, nextId]
      })
      emit(upsertEntry(state, input), isFreeformFocused)
    },
    [emit, isFreeformFocused, state],
  )

  const updateEntryAction = useCallback(
    (id: string, patch: { rule?: RuleId; variants?: RuleVariants; value?: string }) => {
      const current = state.entries.find((entry) => entry.id === id)
      if (current && (patch.rule || patch.variants)) {
        const nextRule = patch.rule ?? current.rule
        const nextVariants = patch.variants ? normalizeVariants(patch.variants) : current.variants
        const nextId = getEntryKey(nextRule, nextVariants)
        if (nextId !== id) {
          setEntryOrder((prev) => {
            const currentIds = state.entries.map((entry) => entry.id)
            const base = prev.filter((item) => currentIds.includes(item))
            for (const item of currentIds) {
              if (!base.includes(item)) {
                base.push(item)
              }
            }
            if (base.includes(nextId)) {
              return base.filter((item) => item !== id)
            }
            return base.map((item) => (item === id ? nextId : item))
          })
        }
      }
      emit(updateEntry(state, id, patch), isFreeformFocused)
    },
    [emit, isFreeformFocused, state],
  )

  const removeEntryAction = useCallback(
    (id: string) => {
      setEntryOrder((prev) => prev.filter((item) => item !== id))
      emit(removeEntry(state, id), isFreeformFocused)
    },
    [emit, isFreeformFocused, state],
  )

  const setFreeformAction = useCallback(
    (text: string, nextCursor?: number) => {
      if (nextCursor !== undefined) {
        setCursor(nextCursor)
      }
      emit(setFreeform(state, text), true)
    },
    [emit, state],
  )

  const handleFreeformFocus = useCallback(() => {
    setDraft({ emittedValue: value, state })
  }, [state, value])

  const handleFreeformBlur = useCallback(() => {
    const promoted = promoteFreeform(state)
    setEntryOrder((prev) => {
      const promotedIds = promoted.entries.map((entry) => entry.id)
      const kept = prev.filter((id) => promotedIds.includes(id))
      for (const id of promotedIds) {
        if (!kept.includes(id)) {
          kept.push(id)
        }
      }
      return kept
    })
    emit(promoted, false)
  }, [emit, state])

  const activeToken = useMemo(
    () => getTokenAtCursor(state.freeform, cursor),
    [state.freeform, cursor],
  )

  const completions = useMemo(
    () =>
      isFreeformFocused
        ? getCompletions(state.freeform, cursor, {
            limit: completionLimit,
            designSystem,
          })
        : [],
    [state.freeform, completionLimit, cursor, designSystem, isFreeformFocused],
  )

  const selectCompletion = useCallback(
    (item: CompletionItem) => {
      const token = getTokenAtCursor(state.freeform, cursor)
      const applied = applyCompletion(state.freeform, token, item)
      setCursor(applied.cursor)
      emit(setFreeform(state, applied.value), true)
      return applied
    },
    [state, cursor, emit],
  )

  const getAvailableRulesAction = useCallback(
    (variants?: RuleVariants) => getAvailableRules(state.entries, variants),
    [state.entries],
  )

  return {
    entries: state.entries,
    freeform: state.freeform,
    isDesignSystemReady: designSystem !== null,
    completions,
    activeToken,
    addEntry: addEntryAction,
    updateEntry: updateEntryAction,
    removeEntry: removeEntryAction,
    setFreeform: setFreeformAction,
    setFreeformCursor: setCursor,
    handleFreeformFocus,
    handleFreeformBlur,
    selectCompletion,
    getAvailableRules: getAvailableRulesAction,
  }
}
