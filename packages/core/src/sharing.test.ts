import { describe, expect, it } from "vitest"

import {
  computeNetBalances,
  simplifySettlements,
  splitEqually,
} from "./sharing"

describe("sharing maths", () => {
  it("splits equally with exact remainder distribution", () => {
    expect(splitEqually(100, [])).toEqual([])
    const shares = splitEqually(1000, ["a", "b", "c"])
    expect(shares).toEqual([
      { userId: "a", amountMinor: 334 },
      { userId: "b", amountMinor: 333 },
      { userId: "c", amountMinor: 333 },
    ])
    expect(shares.reduce((s, x) => s + x.amountMinor, 0)).toBe(1000)
  })

  it("computes balances that sum to zero and clears them via settlements", () => {
    const expenses = [
      {
        paidByUserId: "alice",
        amountMinor: 900,
        shares: splitEqually(900, ["alice", "bob", "carol"]),
      },
      {
        paidByUserId: "bob",
        amountMinor: 300,
        shares: splitEqually(300, ["alice", "bob", "carol"]),
      },
    ]
    const balances = computeNetBalances(expenses)
    const sum = Object.values(balances).reduce((a, b) => a + b, 0)
    expect(sum).toBe(0)
    expect(balances).toEqual({ alice: 500, bob: -100, carol: -400 })

    const suggested = simplifySettlements(balances)
    expect(suggested).toEqual([
      { fromUserId: "carol", toUserId: "alice", amountMinor: 400 },
      { fromUserId: "bob", toUserId: "alice", amountMinor: 100 },
    ])

    const settled = computeNetBalances(expenses, suggested)
    expect(Object.values(settled).every((v) => v === 0)).toBe(true)
  })

  it("handles zero balances and tie-breaking when simplifying settlements", () => {
    const balances = {
      d1: -200,
      d2: -200,
      zero: 0,
      c2: 200,
      c1: 200,
    }
    const suggested = simplifySettlements(balances)
    expect(suggested).toEqual([
      { fromUserId: "d1", toUserId: "c1", amountMinor: 200 },
      { fromUserId: "d2", toUserId: "c2", amountMinor: 200 },
    ])
    expect(simplifySettlements({})).toEqual([])
  })
})
