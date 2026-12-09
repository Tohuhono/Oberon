import { getDesignSystem, type TailwindDesignSystem } from "./design-system"
import { splitVariantSegments } from "./rules"

export type CompletionKind = "utility" | "variant"

export type CompletionItem = {
  label: string
  insertText: string
  kind: CompletionKind
  css: string
  color?: string
}

export type ActiveToken = {
  token: string
  start: number
  end: number
  variantPrefix: string
  usedVariants: string[]
  query: string
}

const indexCache = new WeakMap<
  TailwindDesignSystem,
  { classes: string[]; variants: { name: string; selectors: string }[] }
>()

function getIndex(designSystem: TailwindDesignSystem) {
  const cached = indexCache.get(designSystem)
  if (cached) {
    return cached
  }

  const classes = designSystem.getClassList().map(([className]) => className)
  const variants = designSystem.getVariants().map((variant) => ({
    name: variant.name,
    selectors: variant.selectors({}).join(", "),
  }))

  const index = { classes, variants }
  indexCache.set(designSystem, index)
  return index
}

export function getTokenAtCursor(text: string, cursor: number): ActiveToken {
  const clamped = Math.max(0, Math.min(cursor, text.length))

  let start = clamped
  while (start > 0) {
    const ch = text[start - 1]
    if (!ch || /\s/u.test(ch)) {
      break
    }
    start--
  }

  let end = clamped
  while (end < text.length) {
    const ch = text[end]
    if (!ch || /\s/u.test(ch)) {
      break
    }
    end++
  }

  const token = text.slice(start, end)
  const beforeCursorInToken = text.slice(start, clamped)
  const segments = splitVariantSegments(beforeCursorInToken)
  const query = segments.pop() ?? ""
  const usedVariants = segments
  const variantPrefix = usedVariants.length > 0 ? `${usedVariants.join(":")}:` : ""

  return {
    token,
    start,
    end,
    variantPrefix,
    usedVariants,
    query,
  }
}

function scoreMatch(candidate: string, queryLower: string): number {
  if (!queryLower) {
    return 1
  }
  const lower = candidate.toLowerCase()
  if (lower === queryLower) {
    return 0
  }
  if (lower.startsWith(queryLower)) {
    return 1
  }
  if (lower.includes(queryLower)) {
    return 2
  }
  return -1
}

function summarizeCss(rawCss: string | null): string {
  if (!rawCss) {
    return ""
  }

  const withoutAtProperty = rawCss.replaceAll(/@property\s+[^{]+\{[^}]*\}/gu, "").trim()
  const declarations: string[] = []
  const declRe = /([a-zA-Z-]+)\s*:\s*([^;{}]+);/gu
  let match = declRe.exec(withoutAtProperty)

  while (match) {
    const prop = match[1]?.trim()
    const val = match[2]?.trim()
    if (prop && val && !prop.startsWith("--tw-")) {
      declarations.push(`${prop}: ${val};`)
    }
    match = declRe.exec(withoutAtProperty)
  }

  if (declarations.length > 0) {
    return declarations.slice(0, 3).join(" ")
  }

  return withoutAtProperty.replaceAll(/\s+/gu, " ").slice(0, 120)
}

function extractColorPreview(
  rawCss: string | null,
  designSystem: TailwindDesignSystem,
): string | undefined {
  if (!rawCss) {
    return undefined
  }

  const colorVarMatch = /var\((--color-[a-zA-Z0-9-]+)\)/u.exec(rawCss)
  if (colorVarMatch?.[1]) {
    const resolved = designSystem.resolveThemeValue(colorVarMatch[1])
    if (resolved) {
      return resolved
    }
  }

  const directColorMatch =
    /(?:^|[\s;{])(?:color|background-color|border-color|outline-color|fill|stroke|accent-color|caret-color|text-decoration-color)\s*:\s*(#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\([^;{}]+\)|transparent)\s*;/u.exec(
      rawCss,
    )
  if (directColorMatch?.[1]) {
    return directColorMatch[1]
  }

  return undefined
}

export function getCompletions(
  text: string,
  cursor: number,
  options?: {
    limit?: number
    designSystem?: TailwindDesignSystem | null
  },
): CompletionItem[] {
  const designSystem = options?.designSystem ?? getDesignSystem()
  if (!designSystem) {
    return []
  }

  const limit = options?.limit ?? 25
  const active = getTokenAtCursor(text, cursor)
  if (!active.query && !active.variantPrefix) {
    return []
  }

  const queryLower = active.query.toLowerCase()
  const index = getIndex(designSystem)
  const usedVariantSet = new Set(active.usedVariants)

  const ranked: {
    name: string
    kind: CompletionKind
    score: number
    selectors?: string
  }[] = []

  for (const variant of index.variants) {
    if (usedVariantSet.has(variant.name)) {
      continue
    }
    const score = scoreMatch(variant.name, queryLower)
    if (score >= 0) {
      ranked.push({
        name: variant.name,
        kind: "variant",
        score,
        selectors: variant.selectors,
      })
    }
  }

  for (const className of index.classes) {
    const score = scoreMatch(className, queryLower)
    if (score >= 0) {
      ranked.push({
        name: className,
        kind: "utility",
        score,
      })
    }
  }

  ranked.sort((a, b) => {
    if (a.score !== b.score) {
      return a.score - b.score
    }
    if (a.kind !== b.kind && !queryLower) {
      return a.kind === "utility" ? -1 : 1
    }
    if (a.name.length !== b.name.length) {
      return a.name.length - b.name.length
    }
    return a.name.localeCompare(b.name)
  })

  const top = ranked.slice(0, limit)
  const utilityCandidates = top
    .filter((item) => item.kind === "utility")
    .map((item) => `${active.variantPrefix}${item.name}`)
  const cssResults =
    utilityCandidates.length > 0 ? designSystem.candidatesToCss(utilityCandidates) : []

  let cssIndex = 0
  return top.map((item) => {
    if (item.kind === "variant") {
      const insertText = `${active.variantPrefix}${item.name}:`
      return {
        label: insertText,
        insertText,
        kind: "variant",
        css: item.selectors || `${item.name}:`,
      }
    }

    const rawCss = cssResults[cssIndex++] ?? null
    const insertText = `${active.variantPrefix}${item.name}`
    const color = extractColorPreview(rawCss, designSystem)
    return {
      label: insertText,
      insertText,
      kind: "utility",
      css: summarizeCss(rawCss),
      ...(color ? { color } : {}),
    }
  })
}

export function applyCompletion(
  text: string,
  tokenRange: Pick<ActiveToken, "start" | "end">,
  item: Pick<CompletionItem, "insertText" | "kind">,
): { value: string; cursor: number } {
  const before = text.slice(0, tokenRange.start)
  const after = text.slice(tokenRange.end)
  const needsTrailingSpace = item.kind === "utility" && (after.length === 0 || !/^\s/u.test(after))
  const inserted = needsTrailingSpace ? `${item.insertText} ` : item.insertText
  const value = `${before}${inserted}${after}`
  const cursor = before.length + inserted.length
  return { value, cursor }
}
