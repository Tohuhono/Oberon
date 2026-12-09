"use client"

import { Cross2Icon, ResetIcon } from "@radix-ui/react-icons"
import {
  BREAKPOINTS,
  formatVariantPrefix,
  getEntryKey,
  getRuleDefinition,
  isBreakpoint,
  isRuleId,
  RULE_DEFINITIONS,
  useClassNameEditor,
  type Breakpoint,
  type CompletionItem,
  type RuleGroup,
  type RuleId,
  type RuleVariants,
  type StructuredEntry,
} from "@tohuhono/tailwind-class-editor"
import { cn } from "@tohuhono/utils"
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react"

import { Button } from "./button"
import { Input } from "./input"
import { Label } from "./label"
import { Popover, PopoverContent } from "./popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "./select"
import { Separator } from "./separator"
import { Textarea } from "./textarea"

const CUSTOM_VALUE_SENTINEL = "__custom__"

type ModifierType = "breakpoint" | "dark"

type ModifierEntry = { type: "breakpoint"; value: Breakpoint } | { type: "dark" }

const MODIFIER_TYPE_LABELS: Record<ModifierType, string> = {
  breakpoint: "Breakpoint",
  dark: "Dark only",
}

const GROUP_LABELS: Record<RuleGroup, string> = {
  padding: "Padding",
  width: "Width",
  height: "Height",
  border: "Border",
}

const GROUP_ORDER: readonly RuleGroup[] = ["padding", "width", "height", "border"]

const GROUPED_RULES = GROUP_ORDER.map((group) => ({
  group,
  label: GROUP_LABELS[group],
  rules: RULE_DEFINITIONS.filter((item) => item.group === group),
})).filter((section) => section.rules.length > 0)

const CANDIDATE_VARIANTS: readonly RuleVariants[] = [
  {},
  ...BREAKPOINTS.map((breakpoint) => ({ breakpoint })),
  { dark: true },
  ...BREAKPOINTS.map((breakpoint) => ({ breakpoint, dark: true })),
]

function variantsToModifiers(variants: RuleVariants): ModifierEntry[] {
  const modifiers: ModifierEntry[] = []
  if (variants.breakpoint) {
    modifiers.push({ type: "breakpoint", value: variants.breakpoint })
  }
  if (variants.dark) {
    modifiers.push({ type: "dark" })
  }
  return modifiers
}

function modifiersToVariants(modifiers: readonly ModifierEntry[]): RuleVariants {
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

function getAvailableModifierTypes(otherModifiers: readonly ModifierEntry[]): ModifierType[] {
  const used = new Set(otherModifiers.map((modifier) => modifier.type))
  const types: ModifierType[] = []
  if (!used.has("breakpoint")) {
    types.push("breakpoint")
  }
  if (!used.has("dark")) {
    types.push("dark")
  }
  return types
}

function formatPresetLabel(value: string) {
  return value === "DEFAULT" ? "default" : value
}

function stripBrackets(value: string) {
  return value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value
}

function findNextVariantsForRule(
  ruleId: RuleId,
  entries: readonly StructuredEntry[],
): RuleVariants {
  const activeIds = new Set(entries.map((entry) => entry.id))
  return CANDIDATE_VARIANTS.find((variants) => !activeIds.has(getEntryKey(ruleId, variants))) ?? {}
}

function RuleSelect({
  value,
  placeholder,
  ariaLabel,
  triggerClassName,
  disabled,
  onValueChange,
}: {
  value: RuleId | null
  placeholder?: string
  ariaLabel: string
  triggerClassName?: string
  disabled?: boolean
  onValueChange: (rule: RuleId) => void
}) {
  const activeRule = value ? getRuleDefinition(value) : null

  return (
    <Select
      disabled={disabled}
      value={value}
      onValueChange={(next) => {
        if (next && isRuleId(next)) {
          onValueChange(next)
        }
      }}
    >
      <SelectTrigger className={triggerClassName} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder}>{activeRule?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-64 overflow-y-auto">
        {GROUPED_RULES.map((section) => (
          <SelectGroup key={section.group}>
            <SelectLabel>{section.label}</SelectLabel>
            {section.rules.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}

function ModifierRow({
  modifier,
  otherModifiers,
  accessibleName,
  disabled,
  onChange,
  onRemove,
}: {
  modifier: ModifierEntry | null
  otherModifiers: readonly ModifierEntry[]
  accessibleName: string
  disabled?: boolean
  onChange: (modifier: ModifierEntry) => void
  onRemove?: () => void
}) {
  const availableTypes = getAvailableModifierTypes(otherModifiers)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-1.5">
      <Select
        disabled={disabled || availableTypes.length === 0}
        value={modifier?.type ?? null}
        onValueChange={(next) => {
          if (next === "breakpoint") {
            onChange({
              type: "breakpoint",
              value: modifier?.type === "breakpoint" ? modifier.value : "sm",
            })
          } else if (next === "dark") {
            onChange({ type: "dark" })
          }
        }}
      >
        <SelectTrigger
          className={modifier?.type === "breakpoint" ? undefined : "col-span-2"}
          aria-label={
            modifier
              ? `Modifier type ${MODIFIER_TYPE_LABELS[modifier.type]} for ${accessibleName}`
              : `Add modifier for ${accessibleName}`
          }
        >
          <SelectValue placeholder="Modifier...">
            {modifier ? MODIFIER_TYPE_LABELS[modifier.type] : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {availableTypes.map((type) => (
            <SelectItem key={type} value={type}>
              {MODIFIER_TYPE_LABELS[type]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {modifier?.type === "breakpoint" ? (
        <Select
          disabled={disabled}
          value={modifier.value}
          onValueChange={(next) => {
            if (next && isBreakpoint(next)) {
              onChange({ type: "breakpoint", value: next })
            }
          }}
        >
          <SelectTrigger
            aria-label={`Breakpoint value for ${accessibleName}`}
            className="w-auto font-mono"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {BREAKPOINTS.map((bp) => (
              <SelectItem key={bp} value={bp} className="font-mono">
                {bp}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={`Remove ${modifier?.type ?? "modifier"} for ${accessibleName}`}
          onClick={onRemove}
        >
          <Cross2Icon aria-hidden="true" />
        </Button>
      ) : (
        <div />
      )}
    </div>
  )
}

function ModifierList({
  variants,
  accessibleName,
  disabled,
  onChange,
}: {
  variants: RuleVariants
  accessibleName: string
  disabled?: boolean
  onChange: (variants: RuleVariants) => void
}) {
  const modifiers = variantsToModifiers(variants)
  const canAddMore = getAvailableModifierTypes(modifiers).length > 0

  return (
    <div className="flex flex-col gap-1.5">
      {modifiers.map((modifier, index) => {
        const others = modifiers.filter((_, i) => i !== index)
        return (
          <ModifierRow
            key={modifier.type}
            modifier={modifier}
            otherModifiers={others}
            accessibleName={accessibleName}
            disabled={disabled}
            onChange={(next) => {
              const updated = modifiers.map((item, i) => (i === index ? next : item))
              onChange(modifiersToVariants(updated))
            }}
            onRemove={() => {
              onChange(modifiersToVariants(others))
            }}
          />
        )
      })}

      {canAddMore ? (
        <ModifierRow
          modifier={null}
          otherModifiers={modifiers}
          accessibleName={accessibleName}
          disabled={disabled}
          onChange={(next) => {
            onChange(modifiersToVariants([...modifiers, next]))
          }}
        />
      ) : null}
    </div>
  )
}

function RuleCard({
  ruleId,
  value,
  variants,
  disabled,
  onRuleChange,
  onValueChange,
  onVariantsChange,
  onRemove,
}: {
  ruleId: RuleId
  value: string
  variants: RuleVariants
  disabled?: boolean
  onRuleChange: (rule: RuleId) => void
  onValueChange: (value: string) => void
  onVariantsChange: (variants: RuleVariants) => void
  onRemove: () => void
}) {
  const activeRule = getRuleDefinition(ruleId)
  const hasValue = activeRule.presets.length > 0 || activeRule.allowArbitrary
  const activeValue = value || activeRule.defaultValue
  const isPreset = activeRule.presets.includes(activeValue)

  const [customEditor, setCustomEditor] = useState<{
    open: boolean
    baseValue: string
    draft: string
  }>(() => ({
    open: !isPreset && activeRule.allowArbitrary,
    baseValue: activeValue,
    draft: stripBrackets(activeValue),
  }))

  const isCustomMode = activeRule.allowArbitrary && (customEditor.open || !isPreset)
  const customDraft =
    customEditor.baseValue === activeValue ? customEditor.draft : stripBrackets(activeValue)

  const commitCustomValue = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setCustomEditor({ open: false, baseValue: activeRule.defaultValue, draft: "" })
      onValueChange(activeRule.defaultValue)
      return
    }
    onValueChange(trimmed)
  }

  const accessibleName = `${formatVariantPrefix(variants)}${activeRule.label}`

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-1.5">
        <RuleSelect
          value={ruleId}
          ariaLabel={`Rule for ${accessibleName}`}
          triggerClassName={hasValue ? undefined : "col-span-2"}
          disabled={disabled}
          onValueChange={onRuleChange}
        />

        {hasValue ? (
          <Select
            disabled={disabled}
            value={isCustomMode ? CUSTOM_VALUE_SENTINEL : activeValue}
            onValueChange={(next) => {
              if (!next) {
                return
              }
              if (next === CUSTOM_VALUE_SENTINEL) {
                setCustomEditor({
                  open: true,
                  baseValue: activeValue,
                  draft: isPreset ? "" : stripBrackets(activeValue),
                })
                return
              }
              setCustomEditor({ open: false, baseValue: next, draft: "" })
              onValueChange(next)
            }}
          >
            <SelectTrigger aria-label={`Value for ${accessibleName}`} className="w-auto font-mono">
              <SelectValue>{isCustomMode ? "custom" : formatPresetLabel(activeValue)}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-h-60 overflow-y-auto">
              {activeRule.presets.map((preset) => (
                <SelectItem key={preset} value={preset} className="font-mono">
                  {formatPresetLabel(preset)}
                </SelectItem>
              ))}
              {activeRule.allowArbitrary ? (
                <SelectItem value={CUSTOM_VALUE_SENTINEL}>Custom...</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={`Remove ${accessibleName}`}
          onClick={onRemove}
        >
          <Cross2Icon aria-hidden="true" />
        </Button>
      </div>

      {isCustomMode ? (
        <div className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-1.5 pl-3">
          <Input
            disabled={disabled}
            aria-label={`Custom value for ${accessibleName}`}
            placeholder="e.g. 12px, 1.5rem"
            value={customDraft}
            className="font-mono"
            onChange={(event) =>
              setCustomEditor({
                open: true,
                baseValue: activeValue,
                draft: event.target.value,
              })
            }
            onBlur={() => commitCustomValue(customDraft)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                commitCustomValue(customDraft)
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label={`Use preset for ${accessibleName}`}
            onClick={() => {
              setCustomEditor({ open: false, baseValue: activeValue, draft: "" })
              if (!isPreset) {
                onValueChange(activeRule.defaultValue)
              }
            }}
          >
            <ResetIcon aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <div className="pl-3">
        <ModifierList
          variants={variants}
          accessibleName={accessibleName}
          disabled={disabled}
          onChange={onVariantsChange}
        />
      </div>
    </div>
  )
}

function NewRuleRow({
  disabled,
  entries,
  onAdd,
}: {
  disabled?: boolean
  entries: readonly StructuredEntry[]
  onAdd: (input: { rule: RuleId; variants?: RuleVariants; value?: string }) => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-1.5">
      <RuleSelect
        value={null}
        placeholder="New rule..."
        ariaLabel="Rule for new rule"
        triggerClassName="col-span-2"
        disabled={disabled}
        onValueChange={(ruleId) => {
          const rule = getRuleDefinition(ruleId)
          onAdd({
            rule: rule.id,
            variants: findNextVariantsForRule(rule.id, entries),
            value: rule.defaultValue,
          })
        }}
      />
      <div />
    </div>
  )
}

function useFreeformAutocomplete({
  editor,
  disabled,
}: {
  editor: ReturnType<typeof useClassNameEditor>
  disabled: boolean
}) {
  const [selection, setSelection] = useState<{ tokenKey: string; index: number }>({
    tokenKey: "",
    index: 0,
  })
  const [dismissedToken, setDismissedToken] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const listboxRef = useRef<HTMLDivElement>(null)

  const currentTokenKey = `${editor.activeToken.start}:${editor.activeToken.token}`
  const isOpen = !disabled && editor.completions.length > 0 && dismissedToken !== currentTokenKey
  const activeIndex =
    editor.completions.length > 0
      ? Math.min(
          selection.tokenKey === currentTokenKey ? selection.index : 0,
          editor.completions.length - 1,
        )
      : 0

  useEffect(() => {
    if (!isOpen || !listboxRef.current) {
      return
    }
    const activeOption = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    )
    activeOption?.scrollIntoView({ block: "nearest" })
  }, [activeIndex, isOpen])

  const acceptCompletion = (item: CompletionItem) => {
    const applied = editor.selectCompletion(item)
    setDismissedToken(null)
    requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (textarea) {
        textarea.focus()
        textarea.setSelectionRange(applied.cursor, applied.cursor)
      }
    })
  }

  const syncCursor = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    editor.setFreeformCursor(event.currentTarget.selectionStart ?? 0)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isOpen) {
      return
    }

    if (event.key === "ArrowDown") {
      event.preventDefault()
      setSelection({
        tokenKey: currentTokenKey,
        index: (activeIndex + 1) % editor.completions.length,
      })
      return
    }

    if (event.key === "ArrowUp") {
      event.preventDefault()
      setSelection({
        tokenKey: currentTokenKey,
        index: (activeIndex - 1 + editor.completions.length) % editor.completions.length,
      })
      return
    }

    if (event.key === "Enter" || event.key === "Tab") {
      const selected = editor.completions[activeIndex]
      if (selected) {
        event.preventDefault()
        acceptCompletion(selected)
      }
      return
    }

    if (event.key === "Escape") {
      event.preventDefault()
      setDismissedToken(currentTokenKey)
    }
  }

  return {
    textareaRef,
    listboxRef,
    isOpen,
    activeIndex,
    acceptCompletion,
    syncCursor,
    handleKeyDown,
    highlightIndex: (index: number) => setSelection({ tokenKey: currentTokenKey, index }),
    handleFocus: () => {
      setDismissedToken(null)
      editor.handleFreeformFocus()
    },
    handleBlur: () => {
      setDismissedToken(null)
      editor.handleFreeformBlur()
    },
    handleChange: (text: string, cursor: number) => {
      setDismissedToken(null)
      editor.setFreeform(text, cursor)
    },
  }
}

export type TailwindClassEditorProps = {
  value: string
  onChange: (value: string) => void
  className?: string
  placeholder?: string
  disabled?: boolean
}

export function TailwindClassEditor({
  value,
  onChange,
  className,
  placeholder = "Add Tailwind classes...",
  disabled = false,
}: TailwindClassEditorProps) {
  const editor = useClassNameEditor({ value, onChange })
  const {
    textareaRef,
    listboxRef,
    isOpen,
    activeIndex,
    acceptCompletion,
    syncCursor,
    handleKeyDown,
    highlightIndex,
    handleFocus,
    handleBlur,
    handleChange,
  } = useFreeformAutocomplete({ editor, disabled })
  const rulesHeadingId = useId()
  const freeformId = useId()
  const listboxId = useId()

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-4", className)}>
      <div role="group" aria-labelledby={rulesHeadingId} className="flex flex-col gap-3">
        <span id={rulesHeadingId} className="text-sm leading-none font-medium">
          Style rules
        </span>

        {editor.entries.map((entry) => (
          <RuleCard
            key={entry.id}
            ruleId={entry.rule}
            value={entry.value}
            variants={entry.variants}
            disabled={disabled}
            onRuleChange={(nextRule) => editor.updateEntry(entry.id, { rule: nextRule })}
            onValueChange={(nextValue) => editor.updateEntry(entry.id, { value: nextValue })}
            onVariantsChange={(nextVariants) =>
              editor.updateEntry(entry.id, { variants: nextVariants })
            }
            onRemove={() => editor.removeEntry(entry.id)}
          />
        ))}

        <NewRuleRow disabled={disabled} entries={editor.entries} onAdd={editor.addEntry} />
      </div>

      <Separator />

      <div className="flex flex-col gap-2">
        <Label htmlFor={freeformId}>Custom classes</Label>
        <Popover open={isOpen}>
          <Textarea
            ref={textareaRef}
            id={freeformId}
            disabled={disabled}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listboxId : undefined}
            aria-activedescendant={isOpen ? `${listboxId}-option-${activeIndex}` : undefined}
            placeholder={placeholder}
            value={editor.freeform}
            className="font-mono"
            onFocus={handleFocus}
            onBlur={handleBlur}
            onChange={(event) => handleChange(event.target.value, event.target.selectionStart ?? 0)}
            onSelect={syncCursor}
            onClick={syncCursor}
            onKeyUp={syncCursor}
            onKeyDown={handleKeyDown}
          />

          <PopoverContent
            anchor={textareaRef}
            align="start"
            initialFocus={false}
            finalFocus={false}
            className="max-h-56 w-(--anchor-width) overflow-y-auto p-1"
          >
            <div
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-label="Tailwind class suggestions"
            >
              {editor.completions.map((item, index) => {
                const isSelected = index === activeIndex
                return (
                  <div
                    key={item.label}
                    id={`${listboxId}-option-${index}`}
                    role="option"
                    data-option-index={index}
                    aria-selected={isSelected}
                    className={cn(
                      "flex cursor-default flex-col gap-0.5 rounded-sm px-2 py-1.5 text-sm select-none",
                      isSelected && "bg-accent text-accent-foreground",
                    )}
                    onMouseEnter={() => highlightIndex(index)}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      acceptCompletion(item)
                    }}
                  >
                    <div className="flex items-center gap-2">
                      {item.color ? (
                        <span
                          aria-hidden="true"
                          className="size-3.5 shrink-0 rounded-xs border"
                          style={{ backgroundColor: item.color }}
                        />
                      ) : null}
                      <span className="truncate font-mono">{item.label}</span>
                      {item.kind === "variant" ? (
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          variant
                        </span>
                      ) : null}
                    </div>
                    {item.css ? (
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {item.css}
                      </span>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}
