export const BREAKPOINTS = ["sm", "md", "lg", "xl", "2xl"] as const

export type Breakpoint = (typeof BREAKPOINTS)[number]

export type RuleVariants = {
  breakpoint?: Breakpoint
  dark?: boolean
}

export type RuleGroup = "padding" | "width" | "height" | "border"

export type RuleId =
  | "p"
  | "px"
  | "py"
  | "pt"
  | "pr"
  | "pb"
  | "pl"
  | "w"
  | "h"
  | "border"
  | "border-x"
  | "border-y"
  | "border-t"
  | "border-r"
  | "border-b"
  | "border-l"
  | "border-style"
  | "rounded"
  | "rounded-t"
  | "rounded-r"
  | "rounded-b"
  | "rounded-l"
  | "rounded-tl"
  | "rounded-tr"
  | "rounded-br"
  | "rounded-bl"

export type RuleDefinition = {
  id: RuleId
  group: RuleGroup
  label: string
  prefix: string
  presets: readonly string[]
  defaultValue: string
  allowArbitrary: boolean
  matchUtility: (utility: string) => string | null
  formatUtility: (value: string) => string
}

const BREAKPOINT_SET = new Set<string>(BREAKPOINTS)

const SPACING_PRESETS = [
  "0",
  "px",
  "0.5",
  "1",
  "1.5",
  "2",
  "2.5",
  "3",
  "3.5",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "14",
  "16",
  "20",
  "24",
  "28",
  "32",
  "36",
  "40",
  "44",
  "48",
  "52",
  "56",
  "60",
  "64",
  "72",
  "80",
  "96",
] as const

const WIDTH_KEYWORDS = [
  "auto",
  "full",
  "screen",
  "svw",
  "lvw",
  "dvw",
  "min",
  "max",
  "fit",
  "3xs",
  "2xs",
  "xs",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
  "6xl",
  "7xl",
] as const

const HEIGHT_KEYWORDS = [
  "auto",
  "full",
  "screen",
  "svh",
  "lvh",
  "dvh",
  "lh",
  "min",
  "max",
  "fit",
] as const

const FRACTION_PRESETS = [
  "1/2",
  "1/3",
  "2/3",
  "1/4",
  "2/4",
  "3/4",
  "1/5",
  "2/5",
  "3/5",
  "4/5",
  "1/6",
  "5/6",
  "1/12",
  "5/12",
  "7/12",
  "11/12",
] as const

const BORDER_WIDTH_PRESETS = ["DEFAULT", "0", "2", "4", "8"] as const

const BORDER_STYLE_PRESETS = ["solid", "dashed", "dotted", "double", "hidden", "none"] as const

const BORDER_RADIUS_PRESETS = [
  "none",
  "xs",
  "sm",
  "DEFAULT",
  "md",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "full",
] as const

const WIDTH_KEYWORD_SET = new Set<string>(WIDTH_KEYWORDS)
const HEIGHT_KEYWORD_SET = new Set<string>(HEIGHT_KEYWORDS)
const BORDER_STYLE_SET = new Set<string>(BORDER_STYLE_PRESETS)
const BORDER_RADIUS_SET = new Set<string>(BORDER_RADIUS_PRESETS.filter((v) => v !== "DEFAULT"))

const NUMBER_RE = /^\d+(?:\.\d+)?$/u
const INTEGER_RE = /^\d+$/u
const FRACTION_RE = /^[1-9]\d*\/[1-9]\d*$/u
const ARBITRARY_RE = /^\[[^\s[\]]+\]$/u
const BORDER_WIDTH_ARBITRARY_RE =
  /^\[(?:length:[^\s[\]]+|0|(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|%|ch|ex|lh|rlh|vh|vw|vmin|vmax|cm|mm|in|pt|pc|cqw|cqh)|calc\([^\s[\]]+\))\]$/u

function isArbitraryValue(value: string) {
  return ARBITRARY_RE.test(value)
}

function isSpacingValue(value: string) {
  return value === "px" || NUMBER_RE.test(value) || isArbitraryValue(value)
}

function createPrefixedMatcher(prefix: string, validateValue: (value: string) => boolean) {
  const fullPrefix = `${prefix}-`
  return (utility: string) => {
    if (!utility.startsWith(fullPrefix)) {
      return null
    }
    const value = utility.slice(fullPrefix.length)
    return validateValue(value) ? value : null
  }
}

function createOptionalDefaultMatcher(prefix: string, validateValue: (value: string) => boolean) {
  const fullPrefix = `${prefix}-`
  return (utility: string) => {
    if (utility === prefix) {
      return "DEFAULT"
    }
    if (!utility.startsWith(fullPrefix)) {
      return null
    }
    const value = utility.slice(fullPrefix.length)
    return validateValue(value) ? value : null
  }
}

function formatOptionalDefaultUtility(prefix: string, value: string) {
  return value === "DEFAULT" || value === "" ? prefix : `${prefix}-${value}`
}

function createPaddingRule(id: "p" | "px" | "py" | "pt" | "pr" | "pb" | "pl", label: string) {
  return {
    id,
    group: "padding" as const,
    label,
    prefix: id,
    presets: SPACING_PRESETS,
    defaultValue: "4",
    allowArbitrary: true,
    matchUtility: createPrefixedMatcher(id, isSpacingValue),
    formatUtility: (value: string) => `${id}-${value}`,
  }
}

function createBorderWidthRule(
  id: "border" | "border-x" | "border-y" | "border-t" | "border-r" | "border-b" | "border-l",
  label: string,
) {
  return {
    id,
    group: "border" as const,
    label,
    prefix: id,
    presets: BORDER_WIDTH_PRESETS,
    defaultValue: "DEFAULT",
    allowArbitrary: true,
    matchUtility: createOptionalDefaultMatcher(
      id,
      (value) => INTEGER_RE.test(value) || BORDER_WIDTH_ARBITRARY_RE.test(value),
    ),
    formatUtility: (value: string) => formatOptionalDefaultUtility(id, value),
  }
}

function createBorderRadiusRule(
  id:
    | "rounded"
    | "rounded-t"
    | "rounded-r"
    | "rounded-b"
    | "rounded-l"
    | "rounded-tl"
    | "rounded-tr"
    | "rounded-br"
    | "rounded-bl",
  label: string,
) {
  return {
    id,
    group: "border" as const,
    label,
    prefix: id,
    presets: BORDER_RADIUS_PRESETS,
    defaultValue: "md",
    allowArbitrary: true,
    matchUtility: createOptionalDefaultMatcher(
      id,
      (value) => BORDER_RADIUS_SET.has(value) || isArbitraryValue(value),
    ),
    formatUtility: (value: string) => formatOptionalDefaultUtility(id, value),
  }
}

export const RULE_DEFINITIONS: readonly RuleDefinition[] = [
  createPaddingRule("p", "Padding"),
  createPaddingRule("px", "Padding X"),
  createPaddingRule("py", "Padding Y"),
  createPaddingRule("pt", "Padding Top"),
  createPaddingRule("pr", "Padding Right"),
  createPaddingRule("pb", "Padding Bottom"),
  createPaddingRule("pl", "Padding Left"),
  {
    id: "w",
    group: "width",
    label: "Width",
    prefix: "w",
    presets: [...WIDTH_KEYWORDS, ...FRACTION_PRESETS, ...SPACING_PRESETS],
    defaultValue: "full",
    allowArbitrary: true,
    matchUtility: createPrefixedMatcher(
      "w",
      (value) => isSpacingValue(value) || FRACTION_RE.test(value) || WIDTH_KEYWORD_SET.has(value),
    ),
    formatUtility: (value) => `w-${value}`,
  },
  {
    id: "h",
    group: "height",
    label: "Height",
    prefix: "h",
    presets: [...HEIGHT_KEYWORDS, ...FRACTION_PRESETS, ...SPACING_PRESETS],
    defaultValue: "full",
    allowArbitrary: true,
    matchUtility: createPrefixedMatcher(
      "h",
      (value) => isSpacingValue(value) || FRACTION_RE.test(value) || HEIGHT_KEYWORD_SET.has(value),
    ),
    formatUtility: (value) => `h-${value}`,
  },
  createBorderWidthRule("border", "Border Width"),
  createBorderWidthRule("border-x", "Border Width X"),
  createBorderWidthRule("border-y", "Border Width Y"),
  createBorderWidthRule("border-t", "Border Width Top"),
  createBorderWidthRule("border-r", "Border Width Right"),
  createBorderWidthRule("border-b", "Border Width Bottom"),
  createBorderWidthRule("border-l", "Border Width Left"),
  {
    id: "border-style",
    group: "border",
    label: "Border Style",
    prefix: "border",
    presets: BORDER_STYLE_PRESETS,
    defaultValue: "solid",
    allowArbitrary: false,
    matchUtility: createPrefixedMatcher("border", (value) => BORDER_STYLE_SET.has(value)),
    formatUtility: (value) => `border-${value}`,
  },
  createBorderRadiusRule("rounded", "Border Radius"),
  createBorderRadiusRule("rounded-t", "Radius Top"),
  createBorderRadiusRule("rounded-r", "Radius Right"),
  createBorderRadiusRule("rounded-b", "Radius Bottom"),
  createBorderRadiusRule("rounded-l", "Radius Left"),
  createBorderRadiusRule("rounded-tl", "Radius Top Left"),
  createBorderRadiusRule("rounded-tr", "Radius Top Right"),
  createBorderRadiusRule("rounded-br", "Radius Bottom Right"),
  createBorderRadiusRule("rounded-bl", "Radius Bottom Left"),
]

export const RULE_MAP: ReadonlyMap<string, RuleDefinition> = new Map(
  RULE_DEFINITIONS.map((rule) => [rule.id, rule]),
)

export function isBreakpoint(value: string): value is Breakpoint {
  return BREAKPOINT_SET.has(value)
}

export function isRuleId(value: string): value is RuleId {
  return RULE_MAP.has(value)
}

export function getRuleDefinition(id: RuleId): RuleDefinition {
  const rule = RULE_MAP.get(id)
  if (!rule) {
    throw new Error(`Unknown rule: ${id}`)
  }
  return rule
}

export function normalizeVariants(variants?: RuleVariants): RuleVariants {
  const normalized: RuleVariants = {}
  if (variants?.breakpoint) {
    normalized.breakpoint = variants.breakpoint
  }
  if (variants?.dark) {
    normalized.dark = true
  }
  return normalized
}

export function getEntryKey(rule: RuleId, variants?: RuleVariants): string {
  const normalized = normalizeVariants(variants)
  return `${rule}|${normalized.breakpoint ?? ""}|${normalized.dark ? "dark" : ""}`
}

export function formatVariantPrefix(variants?: RuleVariants): string {
  const normalized = normalizeVariants(variants)
  const parts: string[] = []
  if (normalized.breakpoint) {
    parts.push(normalized.breakpoint)
  }
  if (normalized.dark) {
    parts.push("dark")
  }
  return parts.length > 0 ? `${parts.join(":")}:` : ""
}

export function splitVariantSegments(token: string): string[] {
  const segments: string[] = []
  let depth = 0
  let start = 0

  for (let i = 0; i < token.length; i++) {
    const ch = token[i]
    if (ch === "[") {
      depth++
    } else if (ch === "]" && depth > 0) {
      depth--
    } else if (ch === ":" && depth === 0) {
      segments.push(token.slice(start, i))
      start = i + 1
    }
  }

  segments.push(token.slice(start))
  return segments
}

export function parseTokenVariants(token: string): {
  variants: RuleVariants
  utility: string
} | null {
  const segments = splitVariantSegments(token)
  const utility = segments.pop()
  if (!utility) {
    return null
  }

  let breakpoint: Breakpoint | undefined
  let dark = false

  for (const segment of segments) {
    if (segment === "dark") {
      if (dark) {
        return null
      }
      dark = true
    } else if (isBreakpoint(segment)) {
      if (breakpoint) {
        return null
      }
      breakpoint = segment
    } else {
      return null
    }
  }

  return {
    variants: normalizeVariants({ breakpoint, dark }),
    utility,
  }
}

export function normalizeRuleValue(rule: RuleDefinition, rawValue: string): string {
  const trimmed = rawValue.trim()
  if (!trimmed) {
    return trimmed
  }
  if (
    rule.allowArbitrary &&
    !trimmed.startsWith("[") &&
    rule.matchUtility(rule.formatUtility(trimmed)) === null
  ) {
    const wrapped = `[${trimmed}]`
    if (rule.matchUtility(rule.formatUtility(wrapped)) !== null) {
      return wrapped
    }
  }
  return trimmed
}
