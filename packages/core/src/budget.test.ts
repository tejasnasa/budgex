import { describe, expect, it } from "vitest"

import {
  budgetPeriodForDate,
  calculateBudgetLine,
  calculateSafeToSpend,
} from "./budget"

describe("budget maths", () => {
  it("computes standard and custom payday periods including Feb and leap years", () => {
    const standard = budgetPeriodForDate("2026-12-15", 1)
    expect(standard.start).toBe("2026-12-01")
    expect(standard.end).toBe("2026-12-31")
    expect(standard.totalDays).toBe(31)
    expect(standard.elapsedDays).toBe(15)
    expect(standard.remainingDays).toBe(17)
    expect(standard.monthKey).toBe("2026-12-01")

    const leap = budgetPeriodForDate("2024-02-28", 31)
    expect(leap.start).toBe("2024-01-31")
    expect(leap.end).toBe("2024-02-28")
    expect(leap.monthKey).toBe("2024-01-01")

    const leapOn29 = budgetPeriodForDate("2024-02-29", 31)
    expect(leapOn29.start).toBe("2024-02-29")
    expect(leapOn29.end).toBe("2024-03-30")
    expect(leapOn29.monthKey).toBe("2024-02-01")

    const nonLeap = budgetPeriodForDate("2026-02-28", 29)
    expect(nonLeap.start).toBe("2026-02-28")
    expect(nonLeap.end).toBe("2026-03-28")

    expect(() => budgetPeriodForDate("bad-date", 1)).toThrow(RangeError)
  })

  it("calculates budget line pace, warnings, overspending and rollover", () => {
    const under = calculateBudgetLine({
      limit: BigInt(10_000),
      spent: BigInt(4_000),
      rolloverEnabled: true,
      rolloverIn: BigInt(2_000),
    })
    expect(under.effectiveLimit).toBe(BigInt(12_000))
    expect(under.remaining).toBe(BigInt(8_000))
    expect(under.rolloverOut).toBe(BigInt(8_000))
    expect(under.status).toBe("under")

    const warn = calculateBudgetLine({
      limit: BigInt(10_000),
      spent: BigInt(8_500),
      rolloverEnabled: false,
    })
    expect(warn.status).toBe("warning")
    expect(warn.rolloverOut).toBe(BigInt(0))

    const over = calculateBudgetLine({
      limit: BigInt(10_000),
      spent: BigInt(12_500),
      rolloverEnabled: true,
    })
    expect(over.status).toBe("over")
    expect(over.remaining).toBe(BigInt(-2_500))
    expect(over.rolloverOut).toBe(BigInt(-2_500))

    const zeroLimit = calculateBudgetLine({
      limit: BigInt(0),
      spent: BigInt(500),
      rolloverEnabled: false,
    })
    expect(zeroLimit.percentUsed).toBe(100)
  })

  it("keeps safe to spend non-negative and explains why it is zero", () => {
    const ok = calculateSafeToSpend({
      spendingAccountsBalance: BigInt(50_000),
      budgetRemaining: BigInt(30_000),
      hasBudgets: true,
      reservedBillsAndGoals: BigInt(5_000),
      daysRemaining: 10,
    })
    expect(ok.totalAvailable).toBe(BigInt(30_000))
    expect(ok.perDay).toBe(BigInt(3_000))
    expect(ok.reason).toBeNull()

    const zeroBalance = calculateSafeToSpend({
      spendingAccountsBalance: BigInt(0),
      budgetRemaining: BigInt(10_000),
      hasBudgets: true,
      daysRemaining: 10,
    })
    expect(zeroBalance.totalAvailable).toBe(BigInt(0))
    expect(zeroBalance.reason).toMatch(/balance/i)

    const zeroReserves = calculateSafeToSpend({
      spendingAccountsBalance: BigInt(10_000),
      budgetRemaining: BigInt(10_000),
      hasBudgets: true,
      reservedBillsAndGoals: BigInt(12_000),
      daysRemaining: 10,
    })
    expect(zeroReserves.totalAvailable).toBe(BigInt(0))
    expect(zeroReserves.reason).toMatch(/Reserved/i)

    const zeroBudget = calculateSafeToSpend({
      spendingAccountsBalance: BigInt(20_000),
      budgetRemaining: BigInt(-500),
      hasBudgets: true,
      daysRemaining: 10,
    })
    expect(zeroBudget.totalAvailable).toBe(BigInt(0))
    expect(zeroBudget.reason).toMatch(/budgets/i)
  })
})
