const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export function isValidCalendarDate(value: string): boolean {
  const match = CALENDAR_DATE_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1) return false
  return day <= daysInMonth(year, month)
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Month must be between 1 and 12")
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function formatCalendarDate(value: Date | string): string {
  if (typeof value === "string") {
    const trimmed = value.slice(0, 10)
    if (!isValidCalendarDate(trimmed)) {
      throw new RangeError(`Invalid calendar date: ${value}`)
    }
    return trimmed
  }
  if (Number.isNaN(value.getTime())) {
    throw new RangeError("Invalid Date instance")
  }
  return value.toISOString().slice(0, 10)
}

/**
 * Returns today's YYYY-MM-DD calendar date in the given IANA timezone.
 */
export function todayInTimezone(
  timezone: string,
  now: Date = new Date()
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value
  if (!year || !month || !day) {
    return now.toISOString().slice(0, 10)
  }
  return `${year}-${month}-${day}`
}

export function addDays(calendarDate: string, days: number): string {
  if (!isValidCalendarDate(calendarDate)) {
    throw new RangeError(`Invalid calendar date: ${calendarDate}`)
  }
  const date = new Date(`${calendarDate}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function compareCalendarDates(a: string, b: string): number {
  if (!isValidCalendarDate(a) || !isValidCalendarDate(b)) {
    throw new RangeError("Arguments must be valid YYYY-MM-DD calendar dates")
  }
  return a < b ? -1 : a > b ? 1 : 0
}
