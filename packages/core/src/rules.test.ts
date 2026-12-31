import { describe, expect, it } from "vitest"
import {
  applyRulesToCandidate,
  ruleMatches,
  type TransactionRuleDefinition,
} from "./rules"

const baseRules: TransactionRuleDefinition[] = [
  {
    id: "r2",
    priority: 20,
    active: true,
    condition: { field: "payee", operator: "contains", value: "swiggy" },
    action: { categoryId: "cat-other", payeeName: "Swiggy" },
  },
  {
    id: "r1",
    priority: 10,
    active: true,
    condition: { field: "payee", operator: "startsWith", value: "swiggy instamart" },
    action: { categoryId: "cat-groceries" },
  },
  {
    id: "r3",
    priority: 30,
    active: true,
    condition: { field: "note", operator: "equals", value: "rent" },
    action: { categoryId: "cat-housing" },
  },
  {
    id: "r4",
    priority: 1,
    active: false,
    condition: { field: "payee", operator: "contains", value: "swiggy" },
    action: { categoryId: "cat-disabled" },
  },
]

describe("rules engine", () => {
  it("matches contains, startsWith, equals, and ignores inactive or empty rules", () => {
    expect(
      ruleMatches(baseRules[0]!, { payeeName: "SWIGGY BANGALORE" })
    ).toBe(true)
    expect(
      ruleMatches(baseRules[2]!, { note: " Rent " })
    ).toBe(true)
    expect(
      ruleMatches(baseRules[3]!, { payeeName: "Swiggy" })
    ).toBe(false)
    expect(
      ruleMatches(
        {
          ...baseRules[0]!,
          condition: { field: "payee", operator: "contains", value: "   " },
        },
        { payeeName: "Swiggy" }
      )
    ).toBe(false)
  })

  it("applies matching rules in priority order without overwriting earlier actions", () => {
    const result = applyRulesToCandidate(baseRules, {
      payeeName: "Swiggy Instamart Order 42",
    })
    expect(result.matchedRuleIds).toEqual(["r1", "r2"])
    expect(result.categoryId).toBe("cat-groceries")
    expect(result.payeeName).toBe("Swiggy")
  })
})
