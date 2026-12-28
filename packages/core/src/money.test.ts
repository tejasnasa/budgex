import { describe, expect, it } from "vitest"

import {
  HIDDEN_AMOUNT,
  currencyDecimals,
  defaultLocaleFor,
  formatMoney,
  parseAmountInput,
} from "./money"

describe("currencyDecimals", () => {
  it("returns the decimals for common currencies", () => {
    expect(currencyDecimals("INR")).toBe(2)
    expect(currencyDecimals("USD")).toBe(2)
    expect(currencyDecimals("JPY")).toBe(0)
    expect(currencyDecimals("KWD")).toBe(3)
  })
})

describe("defaultLocaleFor", () => {
  it("uses Indian grouping for INR and US grouping for others", () => {
    expect(defaultLocaleFor("inr")).toBe("en-IN")
    expect(defaultLocaleFor("USD")).toBe("en-US")
    expect(defaultLocaleFor("KWD")).toBe("en-US")
  })
})

describe("formatMoney", () => {
  it("formats INR with Indian digit grouping", () => {
    expect(formatMoney(12345600, "INR")).toBe("₹1,23,456.00")
    expect(formatMoney(0, "INR")).toBe("₹0.00")
  })

  it("formats USD, JPY and KWD from minor units", () => {
    expect(formatMoney(12345600, "USD")).toBe("$123,456.00")
    expect(formatMoney(123456, "JPY")).toBe("¥123,456")
    expect(formatMoney(123456780, "KWD").replace(/\u00a0/g, " ")).toBe(
      "KWD 123,456.780"
    )
  })

  it("formats negatives and accepts bigint input", () => {
    expect(formatMoney(-123450, "INR")).toBe("-₹1,234.50")
    expect(formatMoney(BigInt(12345600), "USD")).toBe("$123,456.00")
  })

  it("supports explicit locale, display and sign options", () => {
    expect(
      formatMoney(12345600, "USD", { locale: "en-IN" })
    ).toBe("$1,23,456.00")
    expect(
      formatMoney(12345600, "USD", { currencyDisplay: "code" })
    ).toBe("USD 123,456.00")
    expect(formatMoney(12345600, "USD", { signDisplay: "always" })).toBe(
      "+$123,456.00"
    )
  })

  it("returns a fixed mask in privacy mode", () => {
    expect(formatMoney(12345600, "INR", { privacy: true })).toBe(HIDDEN_AMOUNT)
  })

  it("rejects unsafe or non-integer amounts", () => {
    expect(() => formatMoney(1.5, "INR")).toThrow(RangeError)
    expect(() => formatMoney(Number.NaN, "INR")).toThrow(RangeError)
    expect(() => formatMoney(Number.MAX_SAFE_INTEGER + 1, "INR")).toThrow(
      RangeError
    )
    expect(() => formatMoney(BigInt(Number.MAX_SAFE_INTEGER) + BigInt(1), "INR")).toThrow(
      RangeError
    )
  })
})

describe("parseAmountInput", () => {
  it("parses plain and comma separated amounts", () => {
    expect(parseAmountInput("123456", "INR")).toEqual({
      ok: true,
      amountMinor: 12345600,
    })
    expect(parseAmountInput("1,23,456.78", "INR")).toEqual({
      ok: true,
      amountMinor: 12345678,
    })
    expect(parseAmountInput("1,234.5", "USD")).toEqual({
      ok: true,
      amountMinor: 123450,
    })
  })

  it("ignores currency symbols and surrounding spaces", () => {
    expect(parseAmountInput("  ₹ 1,234.50 ", "INR")).toEqual({
      ok: true,
      amountMinor: 123450,
    })
    expect(parseAmountInput("$12", "USD")).toEqual({
      ok: true,
      amountMinor: 1200,
    })
  })

  it("handles leading decimal point and zero padding", () => {
    expect(parseAmountInput(".5", "USD")).toEqual({
      ok: true,
      amountMinor: 50,
    })
    expect(parseAmountInput("0007", "USD")).toEqual({
      ok: true,
      amountMinor: 700,
    })
  })

  it("rounds extra decimal places half up", () => {
    expect(parseAmountInput("1.005", "USD")).toEqual({
      ok: true,
      amountMinor: 101,
    })
    expect(parseAmountInput("1.004", "USD")).toEqual({
      ok: true,
      amountMinor: 100,
    })
    expect(parseAmountInput("9.999", "USD")).toEqual({
      ok: true,
      amountMinor: 1000,
    })
    expect(parseAmountInput("12.6", "JPY")).toEqual({
      ok: true,
      amountMinor: 13,
    })
    expect(parseAmountInput("12.4", "JPY")).toEqual({
      ok: true,
      amountMinor: 12,
    })
    expect(parseAmountInput("1.0006", "KWD")).toEqual({
      ok: true,
      amountMinor: 1001,
    })
  })

  it("rejects empty, invalid and negative text with a readable message", () => {
    expect(parseAmountInput("", "INR")).toEqual({
      ok: false,
      error: "Enter an amount",
    })
    expect(parseAmountInput("   ", "INR")).toEqual({
      ok: false,
      error: "Enter an amount",
    })
    expect(parseAmountInput("abc", "INR")).toEqual({
      ok: false,
      error: "Enter a valid number",
    })
    expect(parseAmountInput("12abc", "INR")).toEqual({
      ok: false,
      error: "Enter a valid number",
    })
    expect(parseAmountInput(".", "INR")).toEqual({
      ok: false,
      error: "Enter a valid number",
    })
    expect(parseAmountInput("-5", "INR")).toEqual({
      ok: false,
      error: "Amount must be zero or more",
    })
  })

  it("rejects amounts that are too large", () => {
    expect(parseAmountInput("12345678901234567", "INR")).toEqual({
      ok: false,
      error: "Amount is too large",
    })
    expect(parseAmountInput("9999999999999999", "INR")).toEqual({
      ok: false,
      error: "Amount is too large",
    })
  })
})
