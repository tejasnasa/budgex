import { addDays, daysInMonth, isValidCalendarDate } from "./dates"

export interface BudgetPeriod {
  /** Inclusive start date YYYY-MM-DD */
  start: string
  /** Inclusive end date YYYY-MM-DD */
  end: string
  /** Total calendar days in the period */
  totalDays: number
  /** Elapsed days including today (clamped to 0..totalDays) */
  elapsedDays: number
  /** Remaining days including today (at least 1 when inside period) */
  remainingDays: number
  /** Canonical month key YYYY-MM-01 for storing budgets */
  monthKey: string
}

function clampDay(year: number, month: number, desiredDay: number): number {
  return Math.min(Math.max(1, desiredDay), daysInMonth(year, month))
}

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function shiftYearMonth(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta
  return {
    year: Math.floor(index / 12),
    month: (index % 12) + 1,
  }
}

/**
 * Computes the inclusive budget period containing `referenceDate` for a custom
 * `monthStartDay` (1..31). Months shorter than `monthStartDay` clamp cleanly
 * to the last day of that month (e.g. Feb 28 / Feb 29 in leap years).
 */
export function budgetPeriodForDate(
  referenceDate: string,
  monthStartDay: number = 1
): BudgetPeriod {
  if (!isValidCalendarDate(referenceDate)) {
    throw new RangeError(`Invalid calendar date: ${referenceDate}`)
  }
  const startDay = Math.min(Math.max(1, Math.trunc(monthStartDay)), 31)
  const year = Number(referenceDate.slice(0, 4))
  const month = Number(referenceDate.slice(5, 7))
  const day = Number(referenceDate.slice(8, 10))

  const currentMonthStartDay = clampDay(year, month, startDay)
  const anchor =
    day >= currentMonthStartDay
      ? { year, month }
      : shiftYearMonth(year, month, -1)

  const nextAnchor = shiftYearMonth(anchor.year, anchor.month, 1)
  const start = `${anchor.year}-${pad2(anchor.month)}-${pad2(
    clampDay(anchor.year, anchor.month, startDay)
  )}`
  const nextStart = `${nextAnchor.year}-${pad2(nextAnchor.month)}-${pad2(
    clampDay(nextAnchor.year, nextAnchor.month, startDay)
  )}`
  const end = addDays(nextStart, -1)

  const startMs = Date.parse(`${start}T00:00:00.000Z`)
  const endMs = Date.parse(`${end}T00:00:00.000Z`)
  const refMs = Date.parse(`${referenceDate}T00:00:00.000Z`)
  const dayMs = 86_400_000

  const totalDays = Math.round((endMs - startMs) / dayMs) + 1
  const elapsedDays = Math.min(
    Math.max(0, Math.round((refMs - startMs) / dayMs) + 1),
    totalDays
  )
  const remainingDays = Math.max(1, totalDays - elapsedDays + 1)

  return {
    start,
    end,
    totalDays,
    elapsedDays,
    remainingDays,
    monthKey: `${anchor.year}-${pad2(anchor.month)}-01`,
  }
}

export interface BudgetLineCalculation {
  limit: bigint
  rolloverIn: bigint
  effectiveLimit: bigint
  spent: bigint
  remaining: bigint
  percentUsed: number
  rolloverOut: bigint
  status: "under" | "warning" | "over"
}

export function calculateBudgetLine(input: {
  limit: bigint
  spent: bigint
  rolloverEnabled: boolean
  rolloverIn?: bigint
}): BudgetLineCalculation {
  const rolloverIn = input.rolloverIn ?? BigInt(0)
  const effectiveLimit = input.limit + rolloverIn
  const remaining = effectiveLimit - input.spent
  const percentUsed =
    effectiveLimit > BigInt(0)
      ? Math.round(Number((input.spent * BigInt(1000)) / effectiveLimit) / 10)
      : input.spent > BigInt(0)
        ? 100
        : 0
  const status =
    input.spent > effectiveLimit
      ? "over"
      : percentUsed >= 80
        ? "warning"
        : "under"

  return {
    limit: input.limit,
    rolloverIn,
    effectiveLimit,
    spent: input.spent,
    remaining,
    percentUsed,
    rolloverOut: input.rolloverEnabled ? remaining : BigInt(0),
    status,
  }
}

export interface SafeToSpendResult {
  spendingAccountsBalance: bigint
  budgetRemaining: bigint
  reservedBillsAndGoals: bigint
  daysRemaining: number
  totalAvailable: bigint
  perDay: bigint
  reason: string | null
}

/**
 * Calculates safe-to-spend without ever returning a negative number.
 * Explains clearly why the value is zero when nothing is available.
 */
export function calculateSafeToSpend(input: {
  spendingAccountsBalance: bigint
  budgetRemaining: bigint
  hasBudgets: boolean
  reservedBillsAndGoals?: bigint
  daysRemaining: number
}): SafeToSpendResult {
  const reserved = input.reservedBillsAndGoals ?? BigInt(0)
  const days = Math.max(1, input.daysRemaining)
  const afterReserves = input.spendingAccountsBalance - reserved

  let baseAvailable = afterReserves
  if (input.hasBudgets && input.budgetRemaining < baseAvailable) {
    baseAvailable = input.budgetRemaining
  }

  const totalAvailable = baseAvailable > BigInt(0) ? baseAvailable : BigInt(0)
  const perDay = totalAvailable / BigInt(days)

  let reason: string | null = null
  if (totalAvailable === BigInt(0)) {
    if (input.spendingAccountsBalance <= BigInt(0)) {
      reason = "Spending accounts have no positive balance."
    } else if (afterReserves <= BigInt(0)) {
      reason = "Reserved bills and goals cover your current balance."
    } else {
      reason = "Monthly budgets are fully spent for this period."
    }
  }

  return {
    spendingAccountsBalance: input.spendingAccountsBalance,
    budgetRemaining: input.budgetRemaining,
    reservedBillsAndGoals: reserved,
    daysRemaining: days,
    totalAvailable,
    perDay,
    reason,
  }
}
