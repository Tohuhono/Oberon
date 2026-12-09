export {
  applyCompletion,
  getCompletions,
  getTokenAtCursor,
  type ActiveToken,
  type CompletionItem,
  type CompletionKind,
} from "./autocomplete"
export { getDesignSystem, loadDesignSystem, type TailwindDesignSystem } from "./design-system"
export {
  formatEntry,
  getAvailableRules,
  parseClassName,
  promoteFreeform,
  removeEntry,
  serializeClassName,
  setFreeform,
  sortClasses,
  updateEntry,
  upsertEntry,
  type EditorState,
  type StructuredEntry,
} from "./parser"
export {
  BREAKPOINTS,
  formatVariantPrefix,
  getEntryKey,
  getRuleDefinition,
  isBreakpoint,
  isRuleId,
  normalizeRuleValue,
  normalizeVariants,
  parseTokenVariants,
  RULE_DEFINITIONS,
  RULE_MAP,
  type Breakpoint,
  type RuleDefinition,
  type RuleGroup,
  type RuleId,
  type RuleVariants,
} from "./rules"
export {
  useClassNameEditor,
  type UseClassNameEditorOptions,
  type UseClassNameEditorResult,
} from "./use-class-name-editor"
