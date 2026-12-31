import { describe, expect, it } from "vitest"
import { escapeCsvCell, parseCsv, serializeCsv } from "./csv"

describe("parseCsv", () => {
  it("parses quoted fields, escaped quotes, CRLF, and strips BOM", () => {
    const csv = '\uFEFFdate,payee,note,amount\r\n2026-12-01,"Coffee, Inc.","Iced ""latte""",-450.50\r\n\r\n2026-12-02,Metro,Commute,-50\n'
    expect(parseCsv(csv)).toEqual([
      ["date", "payee", "note", "amount"],
      ["2026-12-01", "Coffee, Inc.", 'Iced "latte"', "-450.50"],
      ["2026-12-02", "Metro", "Commute", "-50"],
    ])
  })

  it("handles trailing line without newline and empty input", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ])
    expect(parseCsv("")).toEqual([])
  })
})

describe("escapeCsvCell and serializeCsv", () => {
  it("neutralizes spreadsheet formula prefixes", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)")
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0")
    expect(escapeCsvCell("-100")).toBe("'-100")
    expect(escapeCsvCell("@evil")).toBe("'@evil")
  })

  it("quotes commas and double quotes and handles nullish values", () => {
    expect(escapeCsvCell('a,"b"')).toBe('"a,""b"""')
    expect(escapeCsvCell(null)).toBe("")
    expect(escapeCsvCell(undefined)).toBe("")
    expect(
      serializeCsv(["Date", "Note"], [["2026-12-01", "Lunch"]])
    ).toBe("Date,Note\n2026-12-01,Lunch\n")
  })
})
