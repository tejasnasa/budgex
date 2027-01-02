import { describe, expect, it } from "vitest"

import {
  detectTransactionOutliers,
  parseQuickEntryDeterministic,
  redactPiiForAi,
  verifyGroundedNumbers,
} from "./safeguards"

describe("AI safeguards", () => {
  it("redacts emails and long account numbers", () => {
    const out = redactPiiForAi("Paid john.doe@example.com account 123456789012")
    expect(out).not.toContain("john.doe@example.com")
    expect(out).not.toContain("123456789012")
    expect(out).toContain("[email]")
    expect(out).toContain("[number]")
  })

  it("verifies numbers against allowed computed set", () => {
    expect(
      verifyGroundedNumbers("You spent 1,250 across 3 items.", [1250, 3]).ok
    ).toBe(true)
    const bad = verifyGroundedNumbers("You spent 9,999 this month.", [1250])
    expect(bad.ok).toBe(false)
  })

  it("detects duplicate and outlier transactions", () => {
    const flags = detectTransactionOutliers([
      {
        id: "1",
        date: "2026-12-01",
        payee: "Coffee",
        amountMinor: 20000,
        categoryName: "Food",
      },
      {
        id: "2",
        date: "2026-12-01",
        payee: "Coffee",
        amountMinor: 20000,
        categoryName: "Food",
      },
      {
        id: "3",
        date: "2026-12-02",
        payee: "Lunch",
        amountMinor: 25000,
        categoryName: "Food",
      },
      {
        id: "4",
        date: "2026-12-03",
        payee: "Dinner",
        amountMinor: 30000,
        categoryName: "Food",
      },
      {
        id: "5",
        date: "2026-12-04",
        payee: "Banquet",
        amountMinor: 150000,
        categoryName: "Food",
      },
    ])
    expect(
      flags.some((f) => f.kind === "DUPLICATE" && f.transactionId === "2")
    ).toBe(true)
    expect(
      flags.some((f) => f.kind === "OUTLIER" && f.transactionId === "5")
    ).toBe(true)
  })

  it("parses quick entry deterministically", () => {
    const parsed = parseQuickEntryDeterministic(
      "450 lunch with Sam yesterday from HDFC",
      "2026-12-31",
      ["Cash", "HDFC"],
      ["Food", "Transport"]
    )
    expect(parsed.amountText).toBe("450")
    expect(parsed.date).toBe("2026-12-30")
    expect(parsed.accountHint).toBe("HDFC")
    expect(parsed.type).toBe("EXPENSE")
  })
})
