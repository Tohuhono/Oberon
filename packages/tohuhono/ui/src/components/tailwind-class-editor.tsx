"use client"

import { Cross2Icon, ResetIcon } from "@radix-ui/react-icons"
import {
  BREAKPOINTS,
  formatVariantPrefix,
  getRuleDefinition,
  isBreakpoint,
  isRuleId,
  useClassNameEditor,
  type Breakpoint,
  type CompletionItem,
  type RuleDefinition,
  type RuleGroup,
  type RuleId,
  type RuleVariants,
} from "@tohuhono/tailwind-class-editor"
import { cn } from "@tohuhono/utils"
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react"

import { Button } from "./button"
import { Input } from "./input"
import { Label } from "./label"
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

function isModifierType(value: string): value is ModifierType {
  return value === "breakpoint" || value === "dark"
}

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
          if (!next || !isModifierType(next)) {
            return
          }
          if (next === "breakpoint") {
            onChange({
              type: "breakpoint",
              value: modifier?.type === "breakpoint" ? modifier.value : "sm",
            })
          } else {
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
  availableRules,
  disabled,
  placeholder,
  onRuleChange,
  onValueChange,
  onVariantsChange,
  onRemove,
}: {
  ruleId: RuleId | null
  value: string
  variants: RuleVariants
  availableRules: readonly RuleDefinition[]
  disabled?: boolean
  placeholder?: string
  onRuleChange: (rule: RuleId) => void
  onValueChange: (value: string) => void
  onVariantsChange: (variants: RuleVariants) => void
  onRemove?: () => void
}) {
  const activeRule = ruleId ? getRuleDefinition(ruleId) : null
  const hasValue = Boolean(
    activeRule && (activeRule.presets.length > 0 || activeRule.allowArbitrary),
  )
  const activeValue = activeRule ? value || activeRule.defaultValue : ""
  const isPreset = activeRule ? activeRule.presets.includes(activeValue) : true

  const [customEditor, setCustomEditor] = useState<{
    open: boolean
    baseValue: string
    draft: string
  }>(() => ({
    open: Boolean(activeRule && !isPreset && activeRule.allowArbitrary),
    baseValue: activeValue,
    draft: stripBrackets(activeValue),
  }))

  const isCustomMode = Boolean(activeRule?.allowArbitrary && (customEditor.open || !isPreset))
  const customDraft =
    customEditor.baseValue === activeValue ? customEditor.draft : stripBrackets(activeValue)

  const commitCustomValue = (raw: string) => {
    if (!activeRule) {
      return
    }
    const trimmed = raw.trim()
    if (!trimmed) {
      setCustomEditor({ open: false, baseValue: activeRule.defaultValue, draft: "" })
      onValueChange(activeRule.defaultValue)
      return
    }
    onValueChange(trimmed)
  }

  const selectableRules =
    activeRule && !availableRules.some((item) => item.id === activeRule.id)
      ? [activeRule, ...availableRules]
      : availableRules

  const groupedRules = GROUP_ORDER.map((group) => ({
    group,
    label: GROUP_LABELS[group],
    rules: selectableRules.filter((item) => item.group === group),
  })).filter((section) => section.rules.length > 0)

  const prefixLabel = formatVariantPrefix(variants)
  const accessibleName = activeRule ? `${prefixLabel}${activeRule.label}` : "new rule"

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-1.5">
        <Select
          disabled={disabled || selectableRules.length === 0}
          value={ruleId}
          onValueChange={(next) => {
            if (next && isRuleId(next)) {
              onRuleChange(next)
            }
          }}
        >
          <SelectTrigger
            className={hasValue ? undefined : "col-span-2"}
            aria-label={`Rule for ${accessibleName}`}
          >
            <SelectValue placeholder={placeholder}>{activeRule?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-64 overflow-y-auto">
            {groupedRules.map((section) => (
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

        {activeRule && hasValue ? (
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

        {onRemove ? (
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
        ) : (
          <div />
        )}
      </div>

      {isCustomMode && activeRule ? (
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

      {activeRule ? (
        <div className="pl-3">
          <ModifierList
            variants={variants}
            accessibleName={accessibleName}
            disabled={disabled}
            onChange={onVariantsChange}
          />
        </div>
      ) : null}
    </div>
  )
}

function NewRuleRow({
  disabled,
  getAvailableRules,
  onAdd,
}: {
  disabled?: boolean
  getAvailableRules: (variants?: RuleVariants) => RuleDefinition[]
  onAdd: (input: { rule: RuleId; variants?: RuleVariants; value?: string }) => void
}) {
  return (
    <RuleCard
      ruleId={null}
      value=""
      variants={{}}
      availableRules={getAvailableRules({})}
      disabled={disabled}
      placeholder="New rule..."
      onRuleChange={(ruleId) => {
        const rule = getRuleDefinition(ruleId)
        onAdd({ rule: rule.id, value: rule.defaultValue })
      }}
      onValueChange={() => {}}
      onVariantsChange={() => {}}
    />
  )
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
  const [selection, setSelection] = useState<{ tokenKey: string; index: number }>({
    tokenKey: "",
    index: 0,
  })
  const [dismissedToken, setDismissedToken] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const listboxRef = useRef<HTMLDivElement>(null)
  const freeformId = useId()
  const listboxId = useId()

  const currentTokenKey = `${editor.activeToken.start}:${editor.activeToken.token}`
  const isAutocompleteOpen =
    !disabled && editor.completions.length > 0 && dismissedToken !== currentTokenKey
  const activeIndex = selection.tokenKey === currentTokenKey ? selection.index : 0
  const clampedActiveIndex =
    editor.completions.length > 0 ? Math.min(activeIndex, editor.completions.length - 1) : 0

  useEffect(() => {
    if (!isAutocompleteOpen || !listboxRef.current) {
      return
    }
    const activeOption = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${clampedActiveIndex}"]`,
    )
    activeOption?.scrollIntoView({ block: "nearest" })
  }, [clampedActiveIndex, isAutocompleteOpen])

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

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isAutocompleteOpen) {
      return
    }

    if (event.key === "ArrowDown") {
      event.preventDefault()
      setSelection({
        tokenKey: currentTokenKey,
        index: (clampedActiveIndex + 1) % editor.completions.length,
      })
      return
    }

    if (event.key === "ArrowUp") {
      event.preventDefault()
      setSelection({
        tokenKey: currentTokenKey,
        index: (clampedActiveIndex - 1 + editor.completions.length) % editor.completions.length,
      })
      return
    }

    if (event.key === "Enter" || event.key === "Tab") {
      const selected = editor.completions[clampedActiveIndex]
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

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-col gap-3">
        <Label>Style rules</Label>

        {editor.entries.map((entry) => (
          <RuleCard
            key={entry.id}
            ruleId={entry.rule}
            value={entry.value}
            variants={entry.variants}
            availableRules={editor.getAvailableRules(entry.variants)}
            disabled={disabled}
            onRuleChange={(nextRule) => editor.updateEntry(entry.id, { rule: nextRule })}
            onValueChange={(nextValue) => editor.updateEntry(entry.id, { value: nextValue })}
            onVariantsChange={(nextVariants) =>
              editor.updateEntry(entry.id, { variants: nextVariants })
            }
            onRemove={() => editor.removeEntry(entry.id)}
          />
        ))}

        <NewRuleRow
          disabled={disabled}
          getAvailableRules={editor.getAvailableRules}
          onAdd={editor.addEntry}
        />
      </div>

      <Separator />

      <div className="relative flex flex-col gap-2">
        <Label htmlFor={freeformId}>Custom Classes</Label>
        <Textarea
          ref={textareaRef}
          id={freeformId}
          disabled={disabled}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isAutocompleteOpen}
          aria-controls={isAutocompleteOpen ? listboxId : undefined}
          aria-activedescendant={
            isAutocompleteOpen ? `${listboxId}-option-${clampedActiveIndex}` : undefined
          }
          placeholder={placeholder}
          value={editor.freeform}
          className="font-mono"
          onFocus={() => {
            setDismissedToken(null)
            editor.handleFreeformFocus()
          }}
          onBlur={() => {
            setDismissedToken(null)
            editor.handleFreeformBlur()
          }}
          onChange={(event) => {
            setDismissedToken(null)
            editor.setFreeform(event.target.value, event.target.selectionStart ?? 0)
          }}
          onSelect={syncCursor}
          onClick={syncCursor}
          onKeyUp={syncCursor}
          onKeyDown={handleTextareaKeyDown}
        />

        {isAutocompleteOpen ? (
          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label="Tailwind class suggestions"
            className="absolute top-full right-0 left-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          >
            {editor.completions.map((item, index) => {
              const isSelected = index === clampedActiveIndex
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
                  onMouseEnter={() => setSelection({ tokenKey: currentTokenKey, index })}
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
        ) : null}
      </div>
    </div>
  )
}
