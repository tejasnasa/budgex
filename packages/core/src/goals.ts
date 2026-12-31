import {
  addDays,
  compareCalendarDates,
  isValidCalendarDate,
} from "./dates"

export interface GoalContributionSample {
  date: string
  amount: bigint
}

export interface GoalProgressInput {
  targetAmount: bigint
  contributedAmount: bigint
  deadline?: string | null
  today: string
  recentContributions?: GoalContributionSample[]
}

export interface GoalProgressResult {
  targetAmount: bigint
  contributedAmount: bigint
  remainingAmount: bigint
  percentComplete: number
  isMet: boolean
  daysToDeadline: number | null
  requiredPerDay: bigint | null
  pacePerDay: bigint | null
  projectedDate: string | null
}

function diffDays(start: string, end: string): number {
  const startMs = Date.parse(`${start}T00:00:00.000Z`)
  const endMs = Date.parse(`${end}T00:00:00.000Z`)
  return Math.round((endMs - startMs) / 86_400_000)
}

/**
 * Computes progress, required daily contribution, and projected finish date for a goal.
 * Recent pace uses positive net contributions within the last 90 days up to `today`.
 */
export function calculateGoalProgress(
  input: GoalProgressInput
): GoalProgressResult {
  if (!isValidCalendarDate(input.today)) {
    throw new RangeError(`Invalid today date: ${input.today}`)
  }
  if (input.deadline && !isValidCalendarDate(input.deadline)) {
    throw new RangeError(`Invalid deadline date: ${input.deadline}`)
  }
  const targetAmount =
    input.targetAmount > BigInt(0) ? input.targetAmount : BigInt(0)
  const contributedAmount = input.contributedAmount
  const remainingAmount =
    contributedAmount >= targetAmount
      ? BigInt(0)
      : targetAmount - contributedAmount
  const isMet = targetAmount > BigInt(0) && contributedAmount >= targetAmount

  const percentComplete =
    targetAmount === BigInt(0)
      ? 100
      : Math.max(
          0,
          Math.min(
            100,
            Number((contributedAmount * BigInt(1000)) / targetAmount) / 10
          )
        )

  let daysToDeadline: number | null = null
  let requiredPerDay: bigint | null = null
  if (input.deadline) {
    daysToDeadline = diffDays(input.today, input.deadline)
    if (!isMet && daysToDeadline > 0) {
      requiredPerDay =
        (remainingAmount + BigInt(daysToDeadline - 1)) / BigInt(daysToDeadline)
    } else if (!isMet) {
      requiredPerDay = remainingAmount
    } else {
      requiredPerDay = BigInt(0)
    }
  }

  let pacePerDay: bigint | null = null
  let projectedDate: string | null = isMet ? input.today : null

  const windowStart = addDays(input.today, -89)
  const samples = (input.recentContributions ?? []).filter(
    (sample) =>
      isValidCalendarDate(sample.date) &&
      compareCalendarDates(sample.date, windowStart) >= 0 &&
      compareCalendarDates(sample.date, input.today) <= 0
  )

  if (!isMet && samples.length > 0) {
    const netRecent = samples.reduce((sum, s) => sum + s.amount, BigInt(0))
    if (netRecent > BigInt(0)) {
      const earliestDate = samples.reduce(
        (min, s) => (compareCalendarDates(s.date, min) < 0 ? s.date : min),
        input.today
      )
      const spanDays = Math.max(1, diffDays(earliestDate, input.today) + 1)
      const scaledPace = (netRecent * BigInt(1000)) / BigInt(spanDays)
      pacePerDay = netRecent / BigInt(spanDays)
      if (scaledPace > BigInt(0)) {
        const neededDays = Number(
          (remainingAmount * BigInt(1000) + scaledPace - BigInt(1)) / scaledPace
        )
        if (neededDays >= 0 && neededDays <= 36500) {
          projectedDate = addDays(input.today, neededDays)
        }
      }
    }
  }

  return {
    targetAmount,
    contributedAmount,
    remainingAmount,
    percentComplete,
    isMet,
    daysToDeadline,
    requiredPerDay,
    pacePerDay,
    projectedDate,
  }
}

/**
 * Calculates the tracked round-up spare change for an expense in minor units.
 * Returns 0 for zero/negative expenses, invalid multiples, or exact multiples.
 */
export function calculateRoundUp(
  expenseMinor: bigint,
  multipleMinor: bigint
): bigint {
  if (expenseMinor <= BigInt(0) || multipleMinor <= BigInt(0)) {
    return BigInt(0)
  }
  const remainder = expenseMinor % multipleMinor
  if (remainder === BigInt(0)) return BigInt(0)
  return multipleMinor - remainder
}
