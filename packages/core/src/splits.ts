export type LedgerTransactionType =
  | "EXPENSE"
  | "INCOME"
  | "TRANSFER"
  | "ADJUSTMENT"

/**
 * Splits a whole minor-unit total proportionally according to positive weights.
 * Any leftover minor unit goes to the largest split (breaking ties toward the
 * earliest index) so the returned array always sums exactly to total.
 */
export function allocateSplits(total: bigint, weights: readonly bigint[]): bigint[] {
  if (weights.length === 0) {
    throw new RangeError("At least one split weight is required")
  }
  if (total < BigInt(0)) {
    throw new RangeError("Total must be zero or greater")
  }
  if (weights.some((weight) => weight <= BigInt(0))) {
    throw new RangeError("Each split weight must be greater than zero")
  }

  const weightSum = weights.reduce((sum, weight) => sum + weight, BigInt(0))
  const parts = weights.map((weight) => (total * weight) / weightSum)
  const allocated = parts.reduce((sum, part) => sum + part, BigInt(0))
  const remainder = total - allocated

  if (remainder !== BigInt(0)) {
    let largestIndex = 0
    for (let index = 1; index < parts.length; index += 1) {
      if (parts[index]! > parts[largestIndex]!) {
        largestIndex = index
      }
    }
    parts[largestIndex] = parts[largestIndex]! + remainder
  }

  return parts
}

/**
 * Splits a whole minor-unit total evenly across count items, placing any
 * leftover minor unit on the first split.
 */
export function equalSplit(total: bigint, count: number): bigint[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError("Count must be a positive integer")
  }
  const weights = Array.from({ length: count }, () => BigInt(1))
  return allocateSplits(total, weights)
}

/**
 * Checks whether split amounts sum strictly to the transaction total.
 */
export function validateSplitsSum(
  total: bigint,
  splits: ReadonlyArray<{ amount: bigint }>
): boolean {
  if (splits.length === 0) return false
  const sum = splits.reduce((acc, split) => acc + split.amount, BigInt(0))
  return sum === total
}

/**
 * Signed balance impact of a single posted ledger row.
 * Transfers and adjustments store their signed amount directly on each row.
 * Expenses reduce the balance; incomes increase it.
 */
export function transactionSignedDelta(
  type: LedgerTransactionType,
  amount: bigint
): bigint {
  if (type === "EXPENSE") return -amount
  return amount
}
