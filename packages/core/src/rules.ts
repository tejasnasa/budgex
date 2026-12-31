export type RuleOperator = "contains" | "equals" | "startsWith"

export interface TransactionRuleCondition {
  field: "payee" | "note"
  operator: RuleOperator
  value: string
}

export interface TransactionRuleAction {
  categoryId?: string | null
  payeeName?: string | null
}

export interface TransactionRuleDefinition {
  id: string
  priority: number
  active: boolean
  condition: TransactionRuleCondition
  action: TransactionRuleAction
}

export interface RuleCandidate {
  payeeName?: string | null
  note?: string | null
}

export function ruleMatches(
  rule: TransactionRuleDefinition,
  candidate: RuleCandidate
): boolean {
  if (!rule.active) return false
  const needle = rule.condition.value.trim().toLowerCase()
  if (!needle) return false
  const haystackRaw =
    rule.condition.field === "payee"
      ? (candidate.payeeName ?? "")
      : (candidate.note ?? "")
  const haystack = haystackRaw.toLowerCase()

  switch (rule.condition.operator) {
    case "contains":
      return haystack.includes(needle)
    case "equals":
      return haystack.trim() === needle
    case "startsWith":
      return haystack.trim().startsWith(needle)
  }
}

/**
 * Evaluates rules in ascending priority order (lower number wins first)
 * and merges actions for the matching fields without overwriting an earlier match.
 */
export function applyRulesToCandidate(
  rules: TransactionRuleDefinition[],
  candidate: RuleCandidate
): {
  categoryId: string | null
  payeeName: string | null
  matchedRuleIds: string[]
} {
  const ordered = [...rules].sort((a, b) => a.priority - b.priority)
  let categoryId: string | null = null
  let payeeName: string | null = null
  const matchedRuleIds: string[] = []

  for (const rule of ordered) {
    if (!ruleMatches(rule, candidate)) continue
    matchedRuleIds.push(rule.id)
    if (categoryId === null && rule.action.categoryId) {
      categoryId = rule.action.categoryId
    }
    if (payeeName === null && rule.action.payeeName) {
      payeeName = rule.action.payeeName
    }
  }

  return { categoryId, payeeName, matchedRuleIds }
}
