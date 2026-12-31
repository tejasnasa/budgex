import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import {
  allocateSplits,
  equalSplit,
  transactionSignedDelta,
  validateSplitsSum,
} from "./splits"

describe("splits", () => {
  it("always sums exactly to the total for any positive amount and weights", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: BigInt(0), max: BigInt(100_000_000) }),
        fc.array(fc.bigInt({ min: BigInt(1), max: BigInt(10_000) }), {
          minLength: 1,
          maxLength: 20,
        }),
        (total, weights) => {
          const parts = allocateSplits(total, weights)
          expect(parts).toHaveLength(weights.length)
          const sum = parts.reduce((acc, part) => acc + part, BigInt(0))
          expect(sum).toBe(total)
          expect(validateSplitsSum(total, parts.map((amount) => ({ amount })))).toBe(
            true
          )
        }
      )
    )
  })

  it("places leftover minor units on the largest split", () => {
    expect(allocateSplits(BigInt(100), [BigInt(1), BigInt(1), BigInt(1)])).toEqual(
      [BigInt(34), BigInt(33), BigInt(33)]
    )
    expect(allocateSplits(BigInt(101), [BigInt(1), BigInt(3)])).toEqual([
      BigInt(25),
      BigInt(76),
    ])
  })

  it("splits evenly across count items", () => {
    expect(equalSplit(BigInt(1000), 3)).toEqual([
      BigInt(334),
      BigInt(333),
      BigInt(333),
    ])
    expect(() => equalSplit(BigInt(100), 0)).toThrow(RangeError)
  })

  it("rejects invalid split inputs", () => {
    expect(() => allocateSplits(BigInt(10), [])).toThrow(RangeError)
    expect(() => allocateSplits(BigInt(-1), [BigInt(1)])).toThrow(RangeError)
    expect(() => allocateSplits(BigInt(10), [BigInt(0)])).toThrow(RangeError)
    expect(validateSplitsSum(BigInt(10), [])).toBe(false)
    expect(validateSplitsSum(BigInt(10), [{ amount: BigInt(9) }])).toBe(false)
  })

  it("keeps transfers neutral across same-currency accounts", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: BigInt(1), max: BigInt(100_000_000) }),
        (amount) => {
          const outflow = transactionSignedDelta("TRANSFER", -amount)
          const inflow = transactionSignedDelta("TRANSFER", amount)
          expect(outflow + inflow).toBe(BigInt(0))
          expect(transactionSignedDelta("EXPENSE", amount)).toBe(-amount)
          expect(transactionSignedDelta("INCOME", amount)).toBe(amount)
          expect(transactionSignedDelta("ADJUSTMENT", -amount)).toBe(-amount)
        }
      )
    )
  })
})
