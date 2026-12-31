import { isValidCalendarDate } from "./dates"
import { occurrenceDateAtStep } from "./recurring"

export type DebtStrategy = "SNOWBALL" | "AVALANCHE"

export interface DebtInput {
  id: string
  name: string
  balance: bigint
  /** Annual interest rate in basis points (e.g. 1800 = 18.00% APR). */
  aprBps: number
  minimumPayment: bigint
}

export interface DebtMonthSummary {
  monthIndex: number
  date: string
  totalPayment: bigint
  totalInterest: bigint
  totalPrincipal: bigint
  remainingBalance: bigint
}

export interface DebtPayoffResult {
  strategy: DebtStrategy
  months: number
  payoffDate: string | null
  totalInterest: bigint
  totalPaid: bigint
  neverPaidOff: boolean
  unpayableDebtIds: string[]
  payoffOrder: Array<{ id: string; name: string; monthIndex: number; date: string }>
  schedule: DebtMonthSummary[]
}

const MAX_SIMULATION_MONTHS = 600

function monthlyInterestMinor(balance: bigint, aprBps: number): bigint {
  if (balance <= BigInt(0) || aprBps <= 0) return BigInt(0)
  // Rounded half-up: balance * aprBps / (10_000 * 12)
  const denominator = BigInt(120_000)
  return (balance * BigInt(Math.round(aprBps)) + denominator / BigInt(2)) / denominator
}

/**
 * Simulates debt payoff under snowball (smallest balance first) or avalanche (highest APR first).
 * When a debt is paid off, its minimum payment rolls into the next target debt.
 */
export function calculateDebtPayoffPlan(input: {
  debts: DebtInput[]
  extraMonthlyPayment?: bigint
  strategy: DebtStrategy
  startDate: string
}): DebtPayoffResult {
  if (!isValidCalendarDate(input.startDate)) {
    throw new RangeError(`Invalid start date: ${input.startDate}`)
  }

  const active = input.debts
    .filter((d) => d.balance > BigInt(0))
    .map((d) => ({
      ...d,
      remaining: d.balance,
      paidOff: false,
    }))

  const extraBudget =
    input.extraMonthlyPayment && input.extraMonthlyPayment > BigInt(0)
      ? input.extraMonthlyPayment
      : BigInt(0)

  if (active.length === 0) {
    return {
      strategy: input.strategy,
      months: 0,
      payoffDate: input.startDate,
      totalInterest: BigInt(0),
      totalPaid: BigInt(0),
      neverPaidOff: false,
      unpayableDebtIds: [],
      payoffOrder: [],
      schedule: [],
    }
  }

  const sortOrder = [...active].sort((a, b) => {
    if (input.strategy === "SNOWBALL") {
      return a.remaining < b.remaining ? -1 : a.remaining > b.remaining ? 1 : b.aprBps - a.aprBps
    }
    if (b.aprBps !== a.aprBps) return b.aprBps - a.aprBps
    return a.remaining < b.remaining ? -1 : a.remaining > b.remaining ? 1 : 0
  })

  // Check for debts whose first-month interest >= total payment capacity when targeted
  const totalBaseBudget =
    active.reduce((sum, d) => sum + (d.minimumPayment > BigInt(0) ? d.minimumPayment : BigInt(0)), BigInt(0)) +
    extraBudget

  const totalFirstMonthInterest = active.reduce(
    (sum, d) => sum + monthlyInterestMinor(d.remaining, d.aprBps),
    BigInt(0)
  )

  const unpayableDebtIds = active
    .filter((d) => {
      const interest = monthlyInterestMinor(d.remaining, d.aprBps)
      return d.minimumPayment <= interest && extraBudget === BigInt(0)
    })
    .map((d) => d.id)

  if (totalBaseBudget <= totalFirstMonthInterest) {
    return {
      strategy: input.strategy,
      months: 0,
      payoffDate: null,
      totalInterest: BigInt(0),
      totalPaid: BigInt(0),
      neverPaidOff: true,
      unpayableDebtIds: unpayableDebtIds.length > 0 ? unpayableDebtIds : active.map((d) => d.id),
      payoffOrder: [],
      schedule: [],
    }
  }

  let totalInterest = BigInt(0)
  let totalPaid = BigInt(0)
  const schedule: DebtMonthSummary[] = []
  const payoffOrder: Array<{ id: string; name: string; monthIndex: number; date: string }> = []

  for (let month = 1; month <= MAX_SIMULATION_MONTHS; month += 1) {
    const remainingDebts = sortOrder.filter((d) => d.remaining > BigInt(0))
    if (remainingDebts.length === 0) break

    const date = occurrenceDateAtStep(input.startDate, "MONTHLY", 1, month)
    let monthInterest = BigInt(0)
    let monthPaid = BigInt(0)
    let monthPrincipal = BigInt(0)

    // Accrue interest for the month
    for (const debt of remainingDebts) {
      const interest = monthlyInterestMinor(debt.remaining, debt.aprBps)
      debt.remaining += interest
      monthInterest += interest
    }

    // Pay minimum on each active debt, accumulating freed minimums into snowball/avalanche pool
    let extraAvailable = extraBudget
    for (const debt of sortOrder) {
      if (debt.remaining <= BigInt(0)) {
        if (debt.minimumPayment > BigInt(0)) {
          extraAvailable += debt.minimumPayment
        }
        continue
      }
      const minPay = debt.minimumPayment > BigInt(0) ? debt.minimumPayment : BigInt(0)
      const payment = minPay > debt.remaining ? debt.remaining : minPay
      debt.remaining -= payment
      monthPaid += payment
      extraAvailable += minPay - payment
      if (debt.remaining === BigInt(0) && !debt.paidOff) {
        debt.paidOff = true
        payoffOrder.push({ id: debt.id, name: debt.name, monthIndex: month, date })
      }
    }

    // Direct remaining extra budget to the highest-priority debt(s)
    for (const debt of sortOrder) {
      if (extraAvailable <= BigInt(0)) break
      if (debt.remaining <= BigInt(0)) continue
      const extraPay = extraAvailable > debt.remaining ? debt.remaining : extraAvailable
      debt.remaining -= extraPay
      monthPaid += extraPay
      extraAvailable -= extraPay
      if (debt.remaining === BigInt(0) && !debt.paidOff) {
        debt.paidOff = true
        payoffOrder.push({ id: debt.id, name: debt.name, monthIndex: month, date })
      }
    }

    monthPrincipal = monthPaid - monthInterest
    totalInterest += monthInterest
    totalPaid += monthPaid

    const remainingTotal = sortOrder.reduce((sum, d) => sum + d.remaining, BigInt(0))
    schedule.push({
      monthIndex: month,
      date,
      totalPayment: monthPaid,
      totalInterest: monthInterest,
      totalPrincipal: monthPrincipal,
      remainingBalance: remainingTotal,
    })

    if (remainingTotal === BigInt(0)) {
      return {
        strategy: input.strategy,
        months: month,
        payoffDate: date,
        totalInterest,
        totalPaid,
        neverPaidOff: false,
        unpayableDebtIds: [],
        payoffOrder,
        schedule,
      }
    }
  }

  return {
    strategy: input.strategy,
    months: MAX_SIMULATION_MONTHS,
    payoffDate: null,
    totalInterest,
    totalPaid,
    neverPaidOff: true,
    unpayableDebtIds: sortOrder.filter((d) => d.remaining > BigInt(0)).map((d) => d.id),
    payoffOrder,
    schedule,
  }
}

export function compareDebtStrategies(input: {
  debts: DebtInput[]
  extraMonthlyPayment?: bigint
  startDate: string
}) {
  const snowball = calculateDebtPayoffPlan({ ...input, strategy: "SNOWBALL" })
  const avalanche = calculateDebtPayoffPlan({ ...input, strategy: "AVALANCHE" })
  const interestSaved =
    !snowball.neverPaidOff && !avalanche.neverPaidOff
      ? snowball.totalInterest - avalanche.totalInterest
      : BigInt(0)
  const monthsSaved =
    !snowball.neverPaidOff && !avalanche.neverPaidOff
      ? snowball.months - avalanche.months
      : 0

  return {
    snowball,
    avalanche,
    interestSaved,
    monthsSaved,
  }
}
