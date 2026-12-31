import { describe, expect, it } from "vitest"
import { calculateGoalProgress, calculateRoundUp } from "./goals"

describe("calculateGoalProgress", () => {
  it("handles a goal with no contributions", () => {
    const result = calculateGoalProgress({
      targetAmount: BigInt(100_000),
      contributedAmount: BigInt(0),
      deadline: "2026-06-30",
      today: "2026-06-20",
      recentContributions: [],
    })
    expect(result.remainingAmount).toBe(BigInt(100_000))
    expect(result.percentComplete).toBe(0)
    expect(result.isMet).toBe(false)
    expect(result.daysToDeadline).toBe(10)
    expect(result.requiredPerDay).toBe(BigInt(10_000))
    expect(result.pacePerDay).toBeNull()
    expect(result.projectedDate).toBeNull()
  })

  it("handles an already-met target", () => {
    const result = calculateGoalProgress({
      targetAmount: BigInt(50_000),
      contributedAmount: BigInt(65_000),
      deadline: "2026-06-30",
      today: "2026-06-20",
    })
    expect(result.remainingAmount).toBe(BigInt(0))
    expect(result.percentComplete).toBe(100)
    expect(result.isMet).toBe(true)
    expect(result.requiredPerDay).toBe(BigInt(0))
    expect(result.projectedDate).toBe("2026-06-20")
  })

  it("projects finish date from irregular recent contributions", () => {
    const result = calculateGoalProgress({
      targetAmount: BigInt(100_000),
      contributedAmount: BigInt(40_000),
      today: "2026-06-10",
      recentContributions: [
        { date: "2026-06-01", amount: BigInt(20_000) },
        { date: "2026-06-05", amount: BigInt(-5_000) },
        { date: "2026-06-10", amount: BigInt(5_000) },
      ],
    })
    // 20,000 net over 10 days (June 1..10 inclusive) => 2,000/day => 30 days left for 60,000
    expect(result.pacePerDay).toBe(BigInt(2_000))
    expect(result.projectedDate).toBe("2026-07-10")
  })

  it("handles zero target and past deadlines", () => {
    const zero = calculateGoalProgress({
      targetAmount: BigInt(0),
      contributedAmount: BigInt(0),
      today: "2026-06-10",
    })
    expect(zero.percentComplete).toBe(100)
    expect(zero.isMet).toBe(false)

    const overdue = calculateGoalProgress({
      targetAmount: BigInt(10_000),
      contributedAmount: BigInt(2_000),
      deadline: "2026-06-01",
      today: "2026-06-10",
    })
    expect(overdue.daysToDeadline).toBe(-9)
    expect(overdue.requiredPerDay).toBe(BigInt(8_000))
  })

  it("ignores net-negative recent pace and validates dates", () => {
    const negative = calculateGoalProgress({
      targetAmount: BigInt(10_000),
      contributedAmount: BigInt(1_000),
      today: "2026-06-10",
      recentContributions: [
        { date: "2026-06-01", amount: BigInt(-500) },
      ],
    })
    expect(negative.projectedDate).toBeNull()
    expect(negative.pacePerDay).toBeNull()

    expect(() =>
      calculateGoalProgress({
        targetAmount: BigInt(10_000),
        contributedAmount: BigInt(0),
        today: "bad-date",
      })
    ).toThrow(RangeError)
    expect(() =>
      calculateGoalProgress({
        targetAmount: BigInt(10_000),
        contributedAmount: BigInt(0),
        today: "2026-06-10",
        deadline: "2026-02-30",
      })
    ).toThrow(RangeError)
  })
})

describe("calculateRoundUp", () => {
  it("rounds expenses up to the configured multiple", () => {
    expect(calculateRoundUp(BigInt(12_340), BigInt(10_000))).toBe(BigInt(7_660))
    expect(calculateRoundUp(BigInt(24_500), BigInt(1_000))).toBe(BigInt(500))
    expect(calculateRoundUp(BigInt(20_000), BigInt(10_000))).toBe(BigInt(0))
  })

  it("returns zero for non-positive expenses or multiples", () => {
    expect(calculateRoundUp(BigInt(0), BigInt(10_000))).toBe(BigInt(0))
    expect(calculateRoundUp(BigInt(-500), BigInt(10_000))).toBe(BigInt(0))
    expect(calculateRoundUp(BigInt(500), BigInt(0))).toBe(BigInt(0))
  })
})
