import { addDays, compareCalendarDates, isValidCalendarDate } from "./dates"

export interface ReportTransactionSample {
  date: string
  type: "EXPENSE" | "INCOME" | "TRANSFER" | "ADJUSTMENT"
  homeAmount: bigint
  payeeName?: string | null
}

export interface MonthlyCashFlowPoint {
  month: string
  income: bigint
  expense: bigint
  net: bigint
}

export function buildCashFlowSeries(
  transactions: ReportTransactionSample[]
): MonthlyCashFlowPoint[] {
  const buckets = new Map<string, { income: bigint; expense: bigint }>()

  for (const tx of transactions) {
    if (tx.type !== "INCOME" && tx.type !== "EXPENSE") continue
    if (!isValidCalendarDate(tx.date)) continue
    const month = tx.date.slice(0, 7)
    const entry = buckets.get(month) ?? { income: BigInt(0), expense: BigInt(0) }
    if (tx.type === "INCOME") {
      entry.income += tx.homeAmount
    } else {
      entry.expense += tx.homeAmount
    }
    buckets.set(month, entry)
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([month, totals]) => ({
      month,
      income: totals.income,
      expense: totals.expense,
      net: totals.income - totals.expense,
    }))
}

export interface HeatmapDay {
  date: string
  amount: bigint
  level: 0 | 1 | 2 | 3 | 4
}

export function buildSpendingHeatmap(
  transactions: ReportTransactionSample[],
  startDate: string,
  endDate: string
): HeatmapDay[] {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
    throw new RangeError("Invalid heatmap date range")
  }
  const byDay = new Map<string, bigint>()
  let maxAmount = BigInt(0)

  for (const tx of transactions) {
    if (tx.type !== "EXPENSE") continue
    if (!isValidCalendarDate(tx.date)) continue
    if (
      compareCalendarDates(tx.date, startDate) < 0 ||
      compareCalendarDates(tx.date, endDate) > 0
    ) {
      continue
    }
    const next = (byDay.get(tx.date) ?? BigInt(0)) + tx.homeAmount
    byDay.set(tx.date, next)
    if (next > maxAmount) maxAmount = next
  }

  const days: HeatmapDay[] = []
  let cursor = startDate
  while (compareCalendarDates(cursor, endDate) <= 0) {
    const amount = byDay.get(cursor) ?? BigInt(0)
    let level: 0 | 1 | 2 | 3 | 4 = 0
    if (amount > BigInt(0) && maxAmount > BigInt(0)) {
      const ratio = Number((amount * BigInt(100)) / maxAmount)
      if (ratio >= 75) level = 4
      else if (ratio >= 50) level = 3
      else if (ratio >= 25) level = 2
      else level = 1
    }
    days.push({ date: cursor, amount, level })
    cursor = addDays(cursor, 1)
  }

  return days
}

export interface ScheduledFlow {
  id: string
  date: string
  type: "EXPENSE" | "INCOME"
  amount: bigint
  label?: string
}

export interface ForecastDayPoint {
  date: string
  projectedBalance: bigint
  delta: bigint
  belowZero: boolean
}

export interface ForecastResult {
  startDate: string
  endDate: string
  startingBalance: bigint
  endingBalance: bigint
  lowestBalance: bigint
  lowestDate: string
  firstShortfallDate: string | null
  points: ForecastDayPoint[]
}

/**
 * Projects daily account balance forward for `days` days (default 90)
 * combining known scheduled bills/income with average daily variable spend.
 */
export function forecastBalance(input: {
  startingBalance: bigint
  startDate: string
  days?: number
  scheduledFlows: ScheduledFlow[]
  dailyVariableSpend: bigint
  excludedFlowIds?: string[]
}): ForecastResult {
  if (!isValidCalendarDate(input.startDate)) {
    throw new RangeError(`Invalid forecast startDate: ${input.startDate}`)
  }
  const days = Math.max(1, Math.min(365, input.days ?? 90))
  const excluded = new Set(input.excludedFlowIds ?? [])
  const flowByDate = new Map<string, bigint>()

  for (const flow of input.scheduledFlows) {
    if (excluded.has(flow.id)) continue
    if (!isValidCalendarDate(flow.date)) continue
    const signed = flow.type === "INCOME" ? flow.amount : -flow.amount
    flowByDate.set(flow.date, (flowByDate.get(flow.date) ?? BigInt(0)) + signed)
  }

  const dailySpend =
    input.dailyVariableSpend > BigInt(0) ? input.dailyVariableSpend : BigInt(0)

  let balance = input.startingBalance
  let lowestBalance = balance
  let lowestDate = input.startDate
  let firstShortfallDate: string | null = balance < BigInt(0) ? input.startDate : null
  const points: ForecastDayPoint[] = []

  for (let i = 1; i <= days; i += 1) {
    const date = addDays(input.startDate, i)
    const scheduled = flowByDate.get(date) ?? BigInt(0)
    const delta = scheduled - dailySpend
    balance += delta
    const belowZero = balance < BigInt(0)
    if (belowZero && firstShortfallDate === null) {
      firstShortfallDate = date
    }
    if (balance < lowestBalance) {
      lowestBalance = balance
      lowestDate = date
    }
    points.push({ date, projectedBalance: balance, delta, belowZero })
  }

  return {
    startDate: input.startDate,
    endDate: addDays(input.startDate, days),
    startingBalance: input.startingBalance,
    endingBalance: balance,
    lowestBalance,
    lowestDate,
    firstShortfallDate,
    points,
  }
}

export interface PayeeSummary {
  payeeName: string
  total: bigint
  count: number
}

export function buildTopPayees(
  transactions: ReportTransactionSample[],
  limit = 10
): PayeeSummary[] {
  const map = new Map<string, { total: bigint; count: number }>()
  for (const tx of transactions) {
    if (tx.type !== "EXPENSE" || !tx.payeeName?.trim()) continue
    const key = tx.payeeName.trim()
    const prev = map.get(key) ?? { total: BigInt(0), count: 0 }
    prev.total += tx.homeAmount
    prev.count += 1
    map.set(key, prev)
  }
  return Array.from(map.entries())
    .map(([payeeName, stats]) => ({ payeeName, ...stats }))
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))
    .slice(0, limit)
}
