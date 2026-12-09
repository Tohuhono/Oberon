"use client"

import { Cross2Icon, ResetIcon } from "@radix-ui/react-icons"
import {
  createClassNameEditor,
  isBreakpoint,
  isRuleId,
  type AppliedCompletion,
  type AutocompleteView,
  type Breakpoint,
  type ClassNameEditorOptions,
  type EntryView,
  type Modifier,
  type ModifierOption,
  type ModifierView,
  type RuleCatalogGroup,
  type RuleId,
} from "@tohuhono/tailwind-class-editor"
import { cn } from "@tohuhono/utils"
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react"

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

function useTailwindClassEditor({
  value,
  onChange,
  disabled,
  completionLimit,
}: ClassNameEditorOptions) {
  const [editor] = useState(() =>
    createClassNameEditor({ value, onChange, disabled, completionLimit }),
  )

  useEffect(() => {
    editor.sync({ value, onChange, disabled, completionLimit })
  }, [editor, value, onChange, disabled, completionLimit])

  useEffect(() => () => editor.dispose(), [editor])

  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot, editor.getSnapshot)

  return { editor, state }
}

function EditorRow({
  primary,
  secondary,
  action,
}: {
  primary: ReactNode
  secondary?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-1.5">
      <div className={secondary ? "min-w-0" : "col-span-2 min-w-0"}>{primary}</div>
      {secondary}
      {action ?? <div />}
    </div>
  )
}

function RuleSelect({
  ruleGroups,
  value,
  label,
  placeholder,
  ariaLabel,
  disabled,
  onValueChange,
}: {
  ruleGroups: readonly RuleCatalogGroup[]
  value: RuleId | null
  label?: string
  placeholder?: string
  ariaLabel: string
  disabled?: boolean
  onValueChange: (rule: RuleId) => void
}) {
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
      <SelectTrigger aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder}>{label}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-60 overflow-y-auto">
        {ruleGroups.map((section) => (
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
  breakpoints,
  modifier,
  availableTypes,
  accessibleName,
  disabled,
  onChange,
  onRemove,
}: {
  breakpoints: readonly Breakpoint[]
  modifier: ModifierView | null
  availableTypes: readonly ModifierOption[]
  accessibleName: string
  disabled?: boolean
  onChange: (modifier: Modifier) => void
  onRemove?: () => void
}) {
  return (
    <EditorRow
      primary={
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
            aria-label={
              modifier
                ? `Modifier type ${modifier.label} for ${accessibleName}`
                : `Add modifier for ${accessibleName}`
            }
          >
            <SelectValue placeholder="Modifier...">{modifier?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {availableTypes.map((option) => (
              <SelectItem key={option.type} value={option.type}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      secondary={
        modifier?.type === "breakpoint" ? (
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
              {breakpoints.map((bp) => (
                <SelectItem key={bp} value={bp} className="font-mono">
                  {bp}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : undefined
      }
      action={
        onRemove ? (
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
        ) : undefined
      }
    />
  )
}

function toModifier(view: ModifierView): Modifier {
  return view.type === "breakpoint" ? { type: "breakpoint", value: view.value } : { type: "dark" }
}

function ModifierList({
  breakpoints,
  entry,
  disabled,
  onChange,
}: {
  breakpoints: readonly Breakpoint[]
  entry: EntryView
  disabled?: boolean
  onChange: (modifiers: readonly Modifier[]) => void
}) {
  const current = entry.modifiers.map(toModifier)

  return (
    <div className="flex flex-col gap-1.5">
      {entry.modifiers.map((modifier, index) => (
        <ModifierRow
          key={modifier.type}
          breakpoints={breakpoints}
          modifier={modifier}
          availableTypes={modifier.availableTypes}
          accessibleName={entry.accessibleName}
          disabled={disabled}
          onChange={(next) => onChange(current.map((item, i) => (i === index ? next : item)))}
          onRemove={() => onChange(current.filter((_, i) => i !== index))}
        />
      ))}

      {entry.availableModifiers.length > 0 ? (
        <ModifierRow
          breakpoints={breakpoints}
          modifier={null}
          availableTypes={entry.availableModifiers}
          accessibleName={entry.accessibleName}
          disabled={disabled}
          onChange={(next) => onChange([...current, next])}
        />
      ) : null}
    </div>
  )
}

function CustomValueRow({
  accessibleName,
  value,
  disabled,
  onChange,
  onCommit,
  onReset,
}: {
  accessibleName: string
  value: string
  disabled?: boolean
  onChange: (value: string) => void
  onCommit: (value: string) => void
  onReset: () => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-1.5 pl-3">
      <Input
        disabled={disabled}
        aria-label={`Custom value for ${accessibleName}`}
        placeholder="e.g. 12px, 1.5rem"
        value={value}
        className="font-mono"
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => onCommit(value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            onCommit(value)
          }
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled}
        aria-label={`Use preset for ${accessibleName}`}
        onClick={onReset}
      >
        <ResetIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

function RuleCard({
  ruleGroups,
  breakpoints,
  entry,
  disabled,
  onRuleChange,
  onValueChange,
  onModifiersChange,
  onRemove,
}: {
  ruleGroups: readonly RuleCatalogGroup[]
  breakpoints: readonly Breakpoint[]
  entry: EntryView
  disabled?: boolean
  onRuleChange: (rule: RuleId) => void
  onValueChange: (value: string) => void
  onModifiersChange: (modifiers: readonly Modifier[]) => void
  onRemove: () => void
}) {
  const [customEditor, setCustomEditor] = useState<{
    open: boolean
    baseValue: string
    draft: string
  }>(() => ({
    open: entry.isCustomValue,
    baseValue: entry.value,
    draft: entry.customValue,
  }))

  const isCustomMode = entry.allowCustomValue && (customEditor.open || entry.isCustomValue)
  const customDraft =
    customEditor.baseValue === entry.value ? customEditor.draft : entry.customValue

  const commitCustomValue = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setCustomEditor({ open: false, baseValue: entry.defaultValue, draft: "" })
    }
    onValueChange(trimmed)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <EditorRow
        primary={
          <RuleSelect
            ruleGroups={ruleGroups}
            value={entry.rule}
            label={entry.label}
            ariaLabel={`Rule for ${entry.accessibleName}`}
            disabled={disabled}
            onValueChange={onRuleChange}
          />
        }
        secondary={
          <Select
            disabled={disabled}
            value={isCustomMode ? CUSTOM_VALUE_SENTINEL : entry.value}
            onValueChange={(next) => {
              if (!next) {
                return
              }
              if (next === CUSTOM_VALUE_SENTINEL) {
                setCustomEditor({
                  open: true,
                  baseValue: entry.value,
                  draft: entry.isCustomValue ? entry.customValue : "",
                })
                return
              }
              setCustomEditor({ open: false, baseValue: next, draft: "" })
              onValueChange(next)
            }}
          >
            <SelectTrigger
              aria-label={`Value for ${entry.accessibleName}`}
              className="w-auto font-mono"
            >
              <SelectValue>{isCustomMode ? "custom" : entry.valueLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-h-60 overflow-y-auto">
              {entry.presets.map((preset) => (
                <SelectItem key={preset.value} value={preset.value} className="font-mono">
                  {preset.label}
                </SelectItem>
              ))}
              {entry.allowCustomValue ? (
                <SelectItem value={CUSTOM_VALUE_SENTINEL}>Custom...</SelectItem>
              ) : null}
            </SelectContent>
          </Select>
        }
        action={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label={`Remove ${entry.accessibleName}`}
            onClick={onRemove}
          >
            <Cross2Icon aria-hidden="true" />
          </Button>
        }
      />

      {isCustomMode ? (
        <CustomValueRow
          accessibleName={entry.accessibleName}
          value={customDraft}
          disabled={disabled}
          onChange={(draft) => setCustomEditor({ open: true, baseValue: entry.value, draft })}
          onCommit={commitCustomValue}
          onReset={() => {
            setCustomEditor({ open: false, baseValue: entry.defaultValue, draft: "" })
            if (entry.isCustomValue) {
              onValueChange(entry.defaultValue)
            }
          }}
        />
      ) : null}

      <div className="pl-3">
        <ModifierList
          breakpoints={breakpoints}
          entry={entry}
          disabled={disabled}
          onChange={onModifiersChange}
        />
      </div>
    </div>
  )
}

function FreeformAutocomplete({
  value,
  placeholder,
  disabled,
  autocomplete,
  onFocus,
  onBlur,
  onChange,
  onCursorChange,
  onNavigate,
  onHighlight,
  onAccept,
  onDismiss,
}: {
  value: string
  placeholder: string
  disabled: boolean
  autocomplete: AutocompleteView
  onFocus: () => void
  onBlur: () => void
  onChange: (text: string, cursor: number) => void
  onCursorChange: (cursor: number) => void
  onNavigate: (direction: "next" | "prev") => void
  onHighlight: (index: number) => void
  onAccept: (index?: number) => AppliedCompletion | null
  onDismiss: () => void
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const listboxRef = useRef<HTMLDivElement>(null)
  const freeformId = useId()
  const listboxId = useId()
  const { isOpen, activeIndex, items } = autocomplete

  useEffect(() => {
    if (!isOpen || !listboxRef.current) {
      return
    }
    const activeOption = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    )
    activeOption?.scrollIntoView({ block: "nearest" })
  }, [activeIndex, isOpen])

  const applyCompletion = (index?: number) => {
    const applied = onAccept(index)
    if (!applied) {
      return
    }
    requestAnimationFrame(() => {
      const textarea = textareaRef.current
      if (textarea) {
        textarea.focus()
        textarea.setSelectionRange(applied.cursor, applied.cursor)
      }
    })
  }

  const syncCursor = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    onCursorChange(event.currentTarget.selectionStart ?? 0)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isOpen) {
      return
    }
    if (event.key === "ArrowDown") {
      event.preventDefault()
      onNavigate("next")
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      onNavigate("prev")
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault()
      applyCompletion()
    } else if (event.key === "Escape") {
      event.preventDefault()
      onDismiss()
    }
  }

  return (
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
          value={value}
          className="font-mono"
          onFocus={onFocus}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value, event.target.selectionStart ?? 0)}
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
          className="max-h-60 w-(--anchor-width) overflow-y-auto p-1"
        >
          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label="Tailwind class suggestions"
          >
            {items.map((item, index) => {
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
                  onMouseEnter={() => onHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    applyCompletion(index)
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
  const { editor, state } = useTailwindClassEditor({ value, onChange, disabled })
  const rulesHeadingId = useId()
  const { ruleGroups, breakpoints } = editor.catalog

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-4", className)}>
      <div role="group" aria-labelledby={rulesHeadingId} className="flex flex-col gap-3">
        <span id={rulesHeadingId} className="text-sm font-medium">
          Style rules
        </span>

        {state.entries.map((entry) => (
          <RuleCard
            key={entry.id}
            ruleGroups={ruleGroups}
            breakpoints={breakpoints}
            entry={entry}
            disabled={disabled}
            onRuleChange={(rule) => editor.updateRule(entry.id, { rule })}
            onValueChange={(nextValue) => editor.updateRule(entry.id, { value: nextValue })}
            onModifiersChange={(modifiers) => editor.updateRule(entry.id, { modifiers })}
            onRemove={() => editor.removeRule(entry.id)}
          />
        ))}

        <EditorRow
          primary={
            <RuleSelect
              ruleGroups={ruleGroups}
              value={null}
              placeholder="New rule..."
              ariaLabel="Rule for new rule"
              disabled={disabled}
              onValueChange={(rule) => editor.addRule(rule)}
            />
          }
        />
      </div>

      <Separator />

      <FreeformAutocomplete
        value={state.freeform}
        placeholder={placeholder}
        disabled={disabled}
        autocomplete={state.autocomplete}
        onFocus={editor.focusFreeform}
        onBlur={editor.blurFreeform}
        onChange={editor.setFreeform}
        onCursorChange={editor.setFreeformCursor}
        onNavigate={editor.navigateCompletions}
        onHighlight={editor.highlightCompletion}
        onAccept={editor.acceptCompletion}
        onDismiss={editor.dismissCompletions}
      />
    </div>
  )
}
