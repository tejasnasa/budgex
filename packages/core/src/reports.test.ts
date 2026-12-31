import { describe, expect, it } from "vitest"
import {
  buildCashFlowSeries,
  buildSpendingHeatmap,
  buildTopPayees,
  forecastBalance,
} from "./reports"

describe("buildCashFlowSeries", () => {
  it("groups income and expenses by month and ignores transfers", () => {
    const series = buildCashFlowSeries([
      { date: "2026-11-01", type: "INCOME", homeAmount: BigInt(100_000) },
      { date: "2026-11-05", type: "EXPENSE", homeAmount: BigInt(40_000) },
      { date: "2026-11-10", type: "TRANSFER", homeAmount: BigInt(50_000) },
      { date: "2026-12-01", type: "EXPENSE", homeAmount: BigInt(20_000) },
    ])
    expect(series).toEqual([
      {
        month: "2026-11",
        income: BigInt(100_000),
        expense: BigInt(40_000),
        net: BigInt(60_000),
      },
      {
        month: "2026-12",
        income: BigInt(0),
        expense: BigInt(20_000),
        net: BigInt(-20_000),
      },
    ])
  })
})

describe("buildSpendingHeatmap", () => {
  it("assigns intensity levels across the calendar window", () => {
    const days = buildSpendingHeatmap(
      [
        { date: "2026-12-01", type: "EXPENSE", homeAmount: BigInt(1_000) },
        { date: "2026-12-02", type: "EXPENSE", homeAmount: BigInt(3_000) },
        { date: "2026-12-03", type: "EXPENSE", homeAmount: BigInt(6_000) },
        { date: "2026-12-04", type: "EXPENSE", homeAmount: BigInt(10_000) },
      ],
      "2026-12-01",
      "2026-12-05"
    )
    expect(days.map((d) => d.level)).toEqual([1, 2, 3, 4, 0])
  })
})

describe("forecastBalance", () => {
  it("warns about a planted shortfall and supports what-if exclusions", () => {
    const base = forecastBalance({
      startingBalance: BigInt(10_000),
      startDate: "2026-12-01",
      days: 10,
      scheduledFlows: [
        { id: "rent", date: "2026-12-05", type: "EXPENSE", amount: BigInt(12_000) },
      ],
      dailyVariableSpend: BigInt(500),
    })
    expect(base.firstShortfallDate).toBe("2026-12-05")
    expect(base.lowestBalance).toBeLessThan(BigInt(0))

    const whatIf = forecastBalance({
      startingBalance: BigInt(10_000),
      startDate: "2026-12-01",
      days: 10,
      scheduledFlows: [
        { id: "rent", date: "2026-12-05", type: "EXPENSE", amount: BigInt(12_000) },
        { id: "salary", date: "2026-12-02", type: "INCOME", amount: BigInt(2_000) },
        { id: "bad", date: "not-a-date", type: "EXPENSE", amount: BigInt(9_000) },
      ],
      dailyVariableSpend: BigInt(500),
      excludedFlowIds: ["rent"],
    })
    expect(whatIf.firstShortfallDate).toBeNull()
    expect(whatIf.endingBalance).toBe(BigInt(7_000))

    expect(() =>
      forecastBalance({
        startingBalance: BigInt(0),
        startDate: "invalid",
        scheduledFlows: [],
        dailyVariableSpend: BigInt(0),
      })
    ).toThrow(RangeError)

    const negativeStart = forecastBalance({
      startingBalance: BigInt(-100),
      startDate: "2026-12-01",
      days: 2,
      scheduledFlows: [],
      dailyVariableSpend: BigInt(-50),
    })
    expect(negativeStart.firstShortfallDate).toBe("2026-12-01")
  })
})

describe("buildTopPayees and validation", () => {
  it("aggregates and ranks top expense payees and validates heatmap dates", () => {
    const top = buildTopPayees([
      { date: "2026-12-01", type: "EXPENSE", homeAmount: BigInt(500), payeeName: "Swiggy" },
      { date: "2026-12-02", type: "EXPENSE", homeAmount: BigInt(700), payeeName: "Swiggy" },
      { date: "2026-12-03", type: "EXPENSE", homeAmount: BigInt(400), payeeName: "Uber" },
      { date: "2026-12-03", type: "EXPENSE", homeAmount: BigInt(900), payeeName: "" },
      { date: "2026-12-03", type: "INCOME", homeAmount: BigInt(900), payeeName: "Salary" },
    ])
    expect(top[0]).toEqual({ payeeName: "Swiggy", total: BigInt(1_200), count: 2 })
    expect(top[1]).toEqual({ payeeName: "Uber", total: BigInt(400), count: 1 })

    expect(() => buildSpendingHeatmap([], "bad", "2026-12-01")).toThrow(RangeError)
    expect(
      buildSpendingHeatmap(
        [
          { date: "2026-11-30", type: "EXPENSE", homeAmount: BigInt(100) },
          { date: "2026-12-10", type: "EXPENSE", homeAmount: BigInt(100) },
          { date: "bad", type: "EXPENSE", homeAmount: BigInt(100) },
          { date: "2026-12-01", type: "INCOME", homeAmount: BigInt(100) },
        ],
        "2026-12-01",
        "2026-12-02"
      )
    ).toHaveLength(2)
  })
})
