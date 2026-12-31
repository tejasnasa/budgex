import { describe, expect, it } from "vitest"
import { calculateDebtPayoffPlan, compareDebtStrategies } from "./debt"

describe("calculateDebtPayoffPlan", () => {
  it("handles zero debts cleanly", () => {
    const result = calculateDebtPayoffPlan({
      debts: [],
      strategy: "AVALANCHE",
      startDate: "2026-01-01",
    })
    expect(result.months).toBe(0)
    expect(result.neverPaidOff).toBe(false)
    expect(result.totalInterest).toBe(BigInt(0))
  })

  it("flags debts that can never be paid off when payment does not exceed interest", () => {
    const result = calculateDebtPayoffPlan({
      debts: [
        {
          id: "card-1",
          name: "High APR Card",
          balance: BigInt(100_000_00), // ₹100,000
          aprBps: 3600, // 36% APR -> ₹3,000/month interest
          minimumPayment: BigInt(2_500_00),
        },
      ],
      extraMonthlyPayment: BigInt(0),
      strategy: "AVALANCHE",
      startDate: "2026-01-01",
    })
    expect(result.neverPaidOff).toBe(true)
    expect(result.unpayableDebtIds).toContain("card-1")
    expect(result.payoffDate).toBeNull()
  })

  it("shows avalanche saves interest over snowball on mixed APR debts", () => {
    const comparison = compareDebtStrategies({
      debts: [
        {
          id: "small-low",
          name: "Small Loan",
          balance: BigInt(10_000_00), // ₹10,000
          aprBps: 600, // 6%
          minimumPayment: BigInt(300_00),
        },
        {
          id: "large-high",
          name: "Credit Card",
          balance: BigInt(50_000_00), // ₹50,000
          aprBps: 2400, // 24%
          minimumPayment: BigInt(2_000_00),
        },
      ],
      extraMonthlyPayment: BigInt(4_000_00),
      startDate: "2026-01-01",
    })

    expect(comparison.snowball.neverPaidOff).toBe(false)
    expect(comparison.avalanche.neverPaidOff).toBe(false)
    expect(comparison.snowball.payoffOrder[0]?.id).toBe("small-low")
    expect(comparison.avalanche.payoffOrder[0]?.id).toBe("large-high")
    expect(comparison.avalanche.totalInterest).toBeLessThan(
      comparison.snowball.totalInterest
    )
    expect(comparison.interestSaved).toBeGreaterThan(BigInt(0))
  })

  it("validates start date and handles equal-APR/equal-balance tie-breaking and 0% APR", () => {
    expect(() =>
      calculateDebtPayoffPlan({
        debts: [],
        strategy: "SNOWBALL",
        startDate: "invalid",
      })
    ).toThrow(RangeError)

    const zeroApr = calculateDebtPayoffPlan({
      debts: [
        { id: "a", name: "A", balance: BigInt(1_000_00), aprBps: 0, minimumPayment: BigInt(500_00) },
        { id: "b", name: "B", balance: BigInt(1_000_00), aprBps: 0, minimumPayment: BigInt(500_00) },
      ],
      strategy: "SNOWBALL",
      startDate: "2026-01-01",
    })
    expect(zeroApr.totalInterest).toBe(BigInt(0))
    expect(zeroApr.months).toBe(2)

    const impossible = compareDebtStrategies({
      debts: [
        { id: "c", name: "C", balance: BigInt(100_000_00), aprBps: 2400, minimumPayment: BigInt(1_000_00) },
      ],
      startDate: "2026-01-01",
    })
    expect(impossible.interestSaved).toBe(BigInt(0))
    expect(impossible.monthsSaved).toBe(0)

    // Equal APR avalanche tie-breaking + extra payment insufficient overall
    const equalApr = calculateDebtPayoffPlan({
      debts: [
        { id: "x", name: "X", balance: BigInt(2_000_00), aprBps: 1200, minimumPayment: BigInt(1_000_00) },
        { id: "y", name: "Y", balance: BigInt(1_000_00), aprBps: 1200, minimumPayment: BigInt(500_00) },
        { id: "z", name: "Z", balance: BigInt(1_000_00), aprBps: 1200, minimumPayment: BigInt(500_00) },
      ],
      strategy: "AVALANCHE",
      startDate: "2026-01-01",
    })
    expect(equalApr.neverPaidOff).toBe(false)
    expect(equalApr.payoffOrder[0]?.id).toBe("y")

    const unpayableWithExtra = calculateDebtPayoffPlan({
      debts: [
        { id: "u", name: "U", balance: BigInt(100_000_00), aprBps: 3600, minimumPayment: BigInt(1_000_00) },
      ],
      extraMonthlyPayment: BigInt(500_00),
      strategy: "AVALANCHE",
      startDate: "2026-01-01",
    })
    expect(unpayableWithExtra.neverPaidOff).toBe(true)
    expect(unpayableWithExtra.unpayableDebtIds).toEqual(["u"])

    const ultraLong = calculateDebtPayoffPlan({
      debts: [
        { id: "l", name: "L", balance: BigInt(1_000_000_00), aprBps: 1200, minimumPayment: BigInt(10_001_00) },
      ],
      strategy: "SNOWBALL",
      startDate: "2026-01-01",
    })
    expect(ultraLong.neverPaidOff).toBe(true)
    expect(ultraLong.months).toBe(600)

    const zeroMin = calculateDebtPayoffPlan({
      debts: [
        { id: "z1", name: "Z1", balance: BigInt(1_000_00), aprBps: 0, minimumPayment: BigInt(0) },
        { id: "z2", name: "Z2", balance: BigInt(1_000_00), aprBps: 0, minimumPayment: BigInt(0) },
      ],
      extraMonthlyPayment: BigInt(1_500_00),
      strategy: "AVALANCHE",
      startDate: "2026-01-01",
    })
    expect(zeroMin.neverPaidOff).toBe(false)
    expect(zeroMin.months).toBe(2)
  })
})
