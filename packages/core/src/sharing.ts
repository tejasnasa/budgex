export interface SharedExpenseInput {
  paidByUserId: string
  amountMinor: number
  shares: Array<{ userId: string; amountMinor: number }>
}

export interface SettlementTransferInput {
  fromUserId: string
  toUserId: string
  amountMinor: number
}

export interface SuggestedSettlement {
  fromUserId: string
  toUserId: string
  amountMinor: number
}

/**
 * Splits a positive total evenly across member IDs, assigning any leftover
 * minor units to the first participants so the shares always sum exactly.
 */
export function splitEqually(
  totalMinor: number,
  memberUserIds: string[]
): Array<{ userId: string; amountMinor: number }> {
  if (memberUserIds.length === 0) return []
  const base = Math.floor(totalMinor / memberUserIds.length)
  let remainder = totalMinor - base * memberUserIds.length
  return memberUserIds.map((userId) => {
    const extra = remainder > 0 ? 1 : 0
    if (remainder > 0) remainder -= 1
    return { userId, amountMinor: base + extra }
  })
}

/**
 * Computes net balance per member. Positive means others owe them money;
 * negative means they owe the group money. Always sums to zero when shares
 * equal expenses.
 */
export function computeNetBalances(
  expenses: SharedExpenseInput[],
  settlements: SettlementTransferInput[] = []
): Record<string, number> {
  const balances: Record<string, number> = {}
  const add = (userId: string, delta: number) => {
    balances[userId] = (balances[userId] ?? 0) + delta
  }

  for (const exp of expenses) {
    add(exp.paidByUserId, exp.amountMinor)
    for (const share of exp.shares) {
      add(share.userId, -share.amountMinor)
    }
  }

  for (const s of settlements) {
    add(s.fromUserId, s.amountMinor)
    add(s.toUserId, -s.amountMinor)
  }

  return balances
}

/**
 * Greedy settlement simplifier that matches the largest debtor with the
 * largest creditor until all balances are cleared.
 */
export function simplifySettlements(
  balances: Record<string, number>
): SuggestedSettlement[] {
  const creditors: Array<{ userId: string; amount: number }> = []
  const debtors: Array<{ userId: string; amount: number }> = []

  for (const [userId, bal] of Object.entries(balances)) {
    if (bal > 0) creditors.push({ userId, amount: bal })
    else if (bal < 0) debtors.push({ userId, amount: -bal })
  }

  creditors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId))
  debtors.sort((a, b) => b.amount - a.amount || a.userId.localeCompare(b.userId))

  const result: SuggestedSettlement[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]!
    const creditor = creditors[j]!
    const pay = Math.min(debtor.amount, creditor.amount)
    if (pay > 0) {
      result.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountMinor: pay,
      })
    }
    debtor.amount -= pay
    creditor.amount -= pay
    if (debtor.amount === 0) i += 1
    if (creditor.amount === 0) j += 1
  }

  return result
}
