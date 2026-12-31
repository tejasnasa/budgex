import {
  addDays,
  compareCalendarDates,
  daysInMonth,
  isValidCalendarDate,
} from "./dates"

export type RecurringFrequency =
  | "DAILY"
  | "WEEKLY"
  | "BIWEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY"

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function addMonthsClamped(
  anchorYear: number,
  anchorMonth: number,
  anchorDay: number,
  monthsToAdd: number
): string {
  const zeroBasedMonth = anchorYear * 12 + (anchorMonth - 1) + monthsToAdd
  const year = Math.floor(zeroBasedMonth / 12)
  const month = (zeroBasedMonth % 12) + 1
  const day = Math.min(anchorDay, daysInMonth(year, month))
  return `${year}-${pad2(month)}-${pad2(day)}`
}

/**
 * Returns the date of the Nth occurrence (0-indexed) from `anchorDate`.
 * Monthly/quarterly/yearly rules always anchor to the original day of month,
 * clamping to month-end (e.g. Jan 31 -> Feb 28 -> Mar 31, or Feb 29 -> Feb 28 -> Feb 29).
 */
export function occurrenceDateAtStep(
  anchorDate: string,
  frequency: RecurringFrequency,
  interval: number,
  step: number
): string {
  if (!isValidCalendarDate(anchorDate)) {
    throw new RangeError(`Invalid anchor date: ${anchorDate}`)
  }
  if (!Number.isInteger(interval) || interval < 1) {
    throw new RangeError("Interval must be a positive integer")
  }
  if (!Number.isInteger(step) || step < 0) {
    throw new RangeError("Step must be a non-negative integer")
  }
  if (step === 0) return anchorDate

  const year = Number(anchorDate.slice(0, 4))
  const month = Number(anchorDate.slice(5, 7))
  const day = Number(anchorDate.slice(8, 10))

  switch (frequency) {
    case "DAILY":
      return addDays(anchorDate, step * interval)
    case "WEEKLY":
      return addDays(anchorDate, step * interval * 7)
    case "BIWEEKLY":
      return addDays(anchorDate, step * interval * 14)
    case "MONTHLY":
      return addMonthsClamped(year, month, day, step * interval)
    case "QUARTERLY":
      return addMonthsClamped(year, month, day, step * interval * 3)
    case "YEARLY":
      return addMonthsClamped(year, month, day, step * interval * 12)
  }
}

export interface DueOccurrencesInput {
  anchorDate: string
  frequency: RecurringFrequency
  interval?: number
  endDate?: string | null
  fromDate: string
  toDate: string
  maxOccurrences?: number
}

/**
 * Lists all scheduled calendar dates in `[fromDate, toDate]` (inclusive),
 * respecting `anchorDate` and optional `endDate`.
 */
export function dueOccurrencesBetween(input: DueOccurrencesInput): string[] {
  const interval = input.interval ?? 1
  const maxOccurrences = input.maxOccurrences ?? 120
  if (
    !isValidCalendarDate(input.anchorDate) ||
    !isValidCalendarDate(input.fromDate) ||
    !isValidCalendarDate(input.toDate)
  ) {
    throw new RangeError("All dates must be valid YYYY-MM-DD calendar dates")
  }
  if (input.endDate && !isValidCalendarDate(input.endDate)) {
    throw new RangeError(`Invalid end date: ${input.endDate}`)
  }
  if (compareCalendarDates(input.toDate, input.fromDate) < 0) return []
  const effectiveEnd =
    input.endDate && compareCalendarDates(input.endDate, input.toDate) < 0
      ? input.endDate
      : input.toDate

  if (compareCalendarDates(effectiveEnd, input.anchorDate) < 0) return []

  const dates: string[] = []
  let step = 0
  const maxSteps = 2000

  while (step < maxSteps && dates.length < maxOccurrences) {
    const candidate = occurrenceDateAtStep(
      input.anchorDate,
      input.frequency,
      interval,
      step
    )
    if (compareCalendarDates(candidate, effectiveEnd) > 0) break
    if (compareCalendarDates(candidate, input.fromDate) >= 0) {
      dates.push(candidate)
    }
    step += 1
  }

  return dates
}

export interface SubscriptionCandidateInput {
  id: string
  payeeName: string
  amount: bigint
  currency: string
  date: string
}

export interface DetectedSubscription {
  key: string
  payeeName: string
  currency: string
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY"
  averageAmount: bigint
  latestAmount: bigint
  previousAmount: bigint | null
  priceIncreased: boolean
  priceChangeMinor: bigint
  yearlyEstimate: bigint
  occurrences: number
  lastDate: string
  nextExpectedDate: string
  transactionIds: string[]
}

function normalizePayee(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

function diffDays(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T00:00:00.000Z`) - Date.parse(`${a}T00:00:00.000Z`)) /
      86_400_000
  )
}

function classifyGap(avgGapDays: number): "WEEKLY" | "MONTHLY" | "YEARLY" | null {
  if (avgGapDays >= 6 && avgGapDays <= 8.5) return "WEEKLY"
  if (avgGapDays >= 26 && avgGapDays <= 35) return "MONTHLY"
  if (avgGapDays >= 350 && avgGapDays <= 380) return "YEARLY"
  return null
}

/**
 * Detects likely subscriptions from posted expense history.
 * Groups by normalized payee and currency, checks amount consistency and cadence,
 * and flags price increases between the two most recent charges.
 */
export function detectSubscriptions(
  transactions: SubscriptionCandidateInput[]
): DetectedSubscription[] {
  const groups = new Map<string, SubscriptionCandidateInput[]>()

  for (const tx of transactions) {
    if (tx.amount <= BigInt(0) || !tx.payeeName.trim()) continue
    if (!isValidCalendarDate(tx.date)) continue
    const key = `${tx.currency}:${normalizePayee(tx.payeeName)}`
    const list = groups.get(key) ?? []
    list.push(tx)
    groups.set(key, list)
  }

  const results: DetectedSubscription[] = []

  for (const [key, items] of groups) {
    const sorted = [...items].sort((a, b) =>
      compareCalendarDates(a.date, b.date)
    )
    if (sorted.length < 2) continue

    const gaps: number[] = []
    for (let i = 1; i < sorted.length; i += 1) {
      gaps.push(diffDays(sorted[i - 1]!.date, sorted[i]!.date))
    }

    const avgGap = gaps.reduce((sum, g) => sum + g, 0) / gaps.length
    const frequency = classifyGap(avgGap)
    if (!frequency) continue

    const maxGapDeviation = frequency === "WEEKLY" ? 2 : frequency === "MONTHLY" ? 6 : 20
    const isRegular = gaps.every((gap) => Math.abs(gap - avgGap) <= maxGapDeviation)
    if (!isRegular) continue

    const sumAmount = sorted.reduce((sum, item) => sum + item.amount, BigInt(0))
    const averageAmount = sumAmount / BigInt(sorted.length)
    if (averageAmount <= BigInt(0)) continue

    // Ignore highly variable spending like regular groceries (> 25% swing from average)
    const consistentAmounts = sorted.every((item) => {
      const diff =
        item.amount > averageAmount
          ? item.amount - averageAmount
          : averageAmount - item.amount
      return diff * BigInt(100) <= averageAmount * BigInt(25)
    })
    if (!consistentAmounts) continue

    const latest = sorted[sorted.length - 1]!
    const previous = sorted.length >= 2 ? sorted[sorted.length - 2]! : null
    const priceChangeMinor = previous ? latest.amount - previous.amount : BigInt(0)
    const priceIncreased = Boolean(
      previous &&
        previous.amount > BigInt(0) &&
        priceChangeMinor * BigInt(100) > previous.amount
    )

    const multiplier =
      frequency === "WEEKLY"
        ? BigInt(52)
        : frequency === "MONTHLY"
          ? BigInt(12)
          : BigInt(1)
    const yearlyEstimate = latest.amount * multiplier

    const nextExpectedDate = occurrenceDateAtStep(
      latest.date,
      frequency,
      1,
      1
    )

    results.push({
      key,
      payeeName: latest.payeeName,
      currency: latest.currency,
      frequency,
      averageAmount,
      latestAmount: latest.amount,
      previousAmount: previous?.amount ?? null,
      priceIncreased,
      priceChangeMinor,
      yearlyEstimate,
      occurrences: sorted.length,
      lastDate: latest.date,
      nextExpectedDate,
      transactionIds: sorted.map((t) => t.id),
    })
  }

  return results.sort((a, b) =>
    a.yearlyEstimate > b.yearlyEstimate
      ? -1
      : a.yearlyEstimate < b.yearlyEstimate
        ? 1
        : 0
  )
}
