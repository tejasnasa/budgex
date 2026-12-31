import { describe, expect, it } from "vitest"

import {
  addDays,
  compareCalendarDates,
  daysInMonth,
  formatCalendarDate,
  isValidCalendarDate,
  todayInTimezone,
} from "./dates"

describe("dates", () => {
  it("validates calendar dates including leap years", () => {
    expect(isValidCalendarDate("2024-02-29")).toBe(true)
    expect(isValidCalendarDate("2026-02-29")).toBe(false)
    expect(isValidCalendarDate("2026-13-01")).toBe(false)
    expect(isValidCalendarDate("2026-00-10")).toBe(false)
    expect(isValidCalendarDate("2026-04-31")).toBe(false)
    expect(isValidCalendarDate("not-a-date")).toBe(false)
  })

  it("returns days in month and rejects invalid months", () => {
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2026, 4)).toBe(30)
    expect(() => daysInMonth(2026, 0)).toThrow(RangeError)
    expect(() => daysInMonth(2026, 13)).toThrow(RangeError)
  })

  it("formats calendar dates from Date instances and strings", () => {
    expect(formatCalendarDate(new Date("2026-12-31T23:59:59.000Z"))).toBe(
      "2026-12-31"
    )
    expect(formatCalendarDate("2026-05-14T00:00:00.000Z")).toBe("2026-05-14")
    expect(() => formatCalendarDate("2026-02-30")).toThrow(RangeError)
    expect(() => formatCalendarDate(new Date("invalid"))).toThrow(RangeError)
  })

  it("keeps today's date in the requested timezone", () => {
    // 2026-12-31 18:00 UTC is 2026-12-31 23:30 IST (and 2026-12-31 13:00 EST).
    const lateIst = new Date("2026-12-31T18:00:00.000Z")
    expect(todayInTimezone("Asia/Kolkata", lateIst)).toBe("2026-12-31")
    // 2026-12-31 19:00 UTC is 2027-01-01 00:30 IST, still 2026-12-31 UTC.
    const nextDayIst = new Date("2026-12-31T19:00:00.000Z")
    expect(todayInTimezone("Asia/Kolkata", nextDayIst)).toBe("2027-01-01")
    expect(todayInTimezone("UTC", nextDayIst)).toBe("2026-12-31")
  })

  it("adds and compares calendar dates", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29")
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31")
    expect(() => addDays("bad", 1)).toThrow(RangeError)

    expect(compareCalendarDates("2026-01-01", "2026-01-02")).toBe(-1)
    expect(compareCalendarDates("2026-01-02", "2026-01-01")).toBe(1)
    expect(compareCalendarDates("2026-01-01", "2026-01-01")).toBe(0)
    expect(() => compareCalendarDates("bad", "2026-01-01")).toThrow(RangeError)
  })
})
