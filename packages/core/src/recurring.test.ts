import { describe, expect, it } from "vitest"
import {
  detectSubscriptions,
  dueOccurrencesBetween,
  occurrenceDateAtStep,
} from "./recurring"

describe("occurrenceDateAtStep", () => {
  it("keeps monthly anchor on the 31st without drifting", () => {
    expect(occurrenceDateAtStep("2026-01-31", "MONTHLY", 1, 0)).toBe("2026-01-31")
    expect(occurrenceDateAtStep("2026-01-31", "MONTHLY", 1, 1)).toBe("2026-02-28")
    expect(occurrenceDateAtStep("2026-01-31", "MONTHLY", 1, 2)).toBe("2026-03-31")
    expect(occurrenceDateAtStep("2026-01-31", "MONTHLY", 1, 3)).toBe("2026-04-30")
  })

  it("handles biweekly and leap-year yearly schedules", () => {
    expect(occurrenceDateAtStep("2024-02-29", "YEARLY", 1, 1)).toBe("2025-02-28")
    expect(occurrenceDateAtStep("2024-02-29", "YEARLY", 1, 4)).toBe("2028-02-29")
    expect(occurrenceDateAtStep("2026-03-01", "BIWEEKLY", 1, 2)).toBe("2026-03-29")
  })

  it("handles daily, weekly, and quarterly schedules", () => {
    expect(occurrenceDateAtStep("2026-01-10", "DAILY", 2, 3)).toBe("2026-01-16")
    expect(occurrenceDateAtStep("2026-01-10", "WEEKLY", 1, 2)).toBe("2026-01-24")
    expect(occurrenceDateAtStep("2026-01-31", "QUARTERLY", 1, 1)).toBe("2026-04-30")
  })

  it("validates anchor date, interval, and step", () => {
    expect(() => occurrenceDateAtStep("2026-13-01", "MONTHLY", 1, 1)).toThrow(RangeError)
    expect(() => occurrenceDateAtStep("2026-01-01", "MONTHLY", 0, 1)).toThrow(RangeError)
    expect(() => occurrenceDateAtStep("2026-01-01", "MONTHLY", 1, -1)).toThrow(RangeError)
  })
})

describe("dueOccurrencesBetween", () => {
  it("catches up missed items over 45 days and respects end dates", () => {
    const missed = dueOccurrencesBetween({
      anchorDate: "2026-01-15",
      frequency: "BIWEEKLY",
      fromDate: "2026-01-15",
      toDate: "2026-03-01",
    })
    expect(missed).toEqual(["2026-01-15", "2026-01-29", "2026-02-12", "2026-02-26"])

    const capped = dueOccurrencesBetween({
      anchorDate: "2026-01-15",
      frequency: "BIWEEKLY",
      endDate: "2026-02-10",
      fromDate: "2026-01-15",
      toDate: "2026-03-01",
    })
    expect(capped).toEqual(["2026-01-15", "2026-01-29"])
  })

  it("returns empty when window is before anchor or reversed and rejects invalid dates", () => {
    expect(
      dueOccurrencesBetween({
        anchorDate: "2026-05-01",
        frequency: "MONTHLY",
        fromDate: "2026-01-01",
        toDate: "2026-02-01",
      })
    ).toEqual([])
    expect(
      dueOccurrencesBetween({
        anchorDate: "2026-01-01",
        frequency: "MONTHLY",
        fromDate: "2026-03-01",
        toDate: "2026-02-01",
      })
    ).toEqual([])
    expect(() =>
      dueOccurrencesBetween({
        anchorDate: "bad",
        frequency: "MONTHLY",
        fromDate: "2026-01-01",
        toDate: "2026-02-01",
      })
    ).toThrow(RangeError)
    expect(() =>
      dueOccurrencesBetween({
        anchorDate: "2026-01-01",
        frequency: "MONTHLY",
        endDate: "bad",
        fromDate: "2026-01-01",
        toDate: "2026-02-01",
      })
    ).toThrow(RangeError)
  })
})

describe("detectSubscriptions", () => {
  it("detects repeating charges, flags price rises, and ignores irregular groceries", () => {
    const detected = detectSubscriptions([
      { id: "1", payeeName: "Netflix", amount: BigInt(49_900), currency: "INR", date: "2026-01-10" },
      { id: "2", payeeName: "netflix", amount: BigInt(49_900), currency: "INR", date: "2026-02-10" },
      { id: "3", payeeName: "Netflix", amount: BigInt(64_900), currency: "INR", date: "2026-03-10" },
      { id: "4", payeeName: "Spotify", amount: BigInt(11_900), currency: "INR", date: "2026-01-05" },
      { id: "5", payeeName: "Spotify", amount: BigInt(11_900), currency: "INR", date: "2026-02-05" },
      { id: "6", payeeName: "Spotify", amount: BigInt(11_900), currency: "INR", date: "2026-03-05" },
      // Weekly subscription
      { id: "w1", payeeName: "Gym Class", amount: BigInt(5_000), currency: "INR", date: "2026-01-01" },
      { id: "w2", payeeName: "Gym Class", amount: BigInt(5_000), currency: "INR", date: "2026-01-08" },
      // Equal yearly estimate sort tie-break
      { id: "y0", payeeName: "Cloud Backup", amount: BigInt(100_000), currency: "INR", date: "2025-01-10" },
      { id: "y0b", payeeName: "Cloud Backup", amount: BigInt(100_000), currency: "INR", date: "2026-01-10" },
      // Yearly subscription
      { id: "y1", payeeName: "Domain", amount: BigInt(100_000), currency: "INR", date: "2025-01-15" },
      { id: "y2", payeeName: "Domain", amount: BigInt(100_000), currency: "INR", date: "2026-01-15" },
      // Irregular cadence -> ignored
      { id: "i1", payeeName: "Cafe", amount: BigInt(2_000), currency: "INR", date: "2026-01-01" },
      { id: "i2", payeeName: "Cafe", amount: BigInt(2_000), currency: "INR", date: "2026-01-19" },
      // Single transaction -> ignored
      { id: "s1", payeeName: "OneOff", amount: BigInt(2_000), currency: "INR", date: "2026-01-01" },
      // Invalid rows -> ignored
      { id: "x1", payeeName: "", amount: BigInt(2_000), currency: "INR", date: "2026-01-01" },
      { id: "x2", payeeName: "BadDate", amount: BigInt(2_000), currency: "INR", date: "bad" },
      // Regular groceries with wildly varying amounts -> ignored
      { id: "7", payeeName: "Fresh Mart", amount: BigInt(40_000), currency: "INR", date: "2026-01-02" },
      { id: "8", payeeName: "Fresh Mart", amount: BigInt(180_000), currency: "INR", date: "2026-02-02" },
      { id: "9", payeeName: "Fresh Mart", amount: BigInt(55_000), currency: "INR", date: "2026-03-02" },
    ])

    expect(detected.map((d) => d.payeeName)).toEqual([
      "Netflix",
      "Gym Class",
      "Spotify",
      "Cloud Backup",
      "Domain",
    ])
    expect(detected[0]?.frequency).toBe("MONTHLY")
    expect(detected[0]?.priceIncreased).toBe(true)
    expect(detected[0]?.priceChangeMinor).toBe(BigInt(15_000))
    expect(detected[0]?.yearlyEstimate).toBe(BigInt(64_900 * 12))
    expect(detected[1]?.frequency).toBe("WEEKLY")
    expect(detected[4]?.frequency).toBe("YEARLY")
  })
})
