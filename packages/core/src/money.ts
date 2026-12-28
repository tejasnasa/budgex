export type MoneyAmount = number | bigint

export interface FormatMoneyOptions {
  locale?: string
  currencyDisplay?: "narrowSymbol" | "symbol" | "code" | "name"
  privacy?: boolean
  signDisplay?: "auto" | "always" | "never" | "exceptZero"
}

export const HIDDEN_AMOUNT = "••••••"

const formatterCache = new Map<string, Intl.NumberFormat>()

function formatter(
  locale: string,
  currency: string,
  currencyDisplay: NonNullable<FormatMoneyOptions["currencyDisplay"]>,
  signDisplay: NonNullable<FormatMoneyOptions["signDisplay"]>
): Intl.NumberFormat {
  const key = `${locale}|${currency}|${currencyDisplay}|${signDisplay}`
  let cached = formatterCache.get(key)
  if (!cached) {
    cached = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay,
      signDisplay,
    })
    formatterCache.set(key, cached)
  }
  return cached
}

/** Number of decimal places used by a currency, for example 2 for INR and 0 for JPY. */
export function currencyDecimals(currency: string): number {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  }).resolvedOptions().maximumFractionDigits ?? 2
}

export function defaultLocaleFor(currency: string): string {
  return currency.toUpperCase() === "INR" ? "en-IN" : "en-US"
}

function toMinorNumber(amount: MoneyAmount): number {
  if (typeof amount === "bigint") {
    if (
      amount > BigInt(Number.MAX_SAFE_INTEGER) ||
      amount < BigInt(Number.MIN_SAFE_INTEGER)
    ) {
      throw new RangeError("Amount is outside the safe integer range")
    }
    return Number(amount)
  }

  if (!Number.isFinite(amount)) {
    throw new RangeError("Amount must be a finite number")
  }

  if (!Number.isInteger(amount)) {
    throw new RangeError("Amount must be a whole number of minor units")
  }

  if (!Number.isSafeInteger(amount)) {
    throw new RangeError("Amount is outside the safe integer range")
  }

  return amount
}

export function formatMoney(
  amountMinor: MoneyAmount,
  currency: string,
  options: FormatMoneyOptions = {}
): string {
  if (options.privacy) return HIDDEN_AMOUNT

  const code = currency.toUpperCase()
  const minor = toMinorNumber(amountMinor)
  const locale = options.locale ?? defaultLocaleFor(code)
  const decimals = currencyDecimals(code)
  const major = minor / 10 ** decimals

  return formatter(
    locale,
    code,
    options.currencyDisplay ?? "narrowSymbol",
    options.signDisplay ?? "auto"
  ).format(major)
}

export type AmountParseResult =
  | { ok: true; amountMinor: number }
  | { ok: false; error: string }

const CURRENCY_SYMBOLS = /[₹$¥€£\s]/g
const MAX_DIGITS = 16

function roundUpDigits(digits: string): string {
  const chars = digits.split("")
  let carry = 1
  for (let index = chars.length - 1; index >= 0 && carry === 1; index -= 1) {
    const next = Number(chars[index]) + carry
    if (next === 10) {
      chars[index] = "0"
    } else {
      chars[index] = String(next)
      carry = 0
    }
  }
  return carry === 1 ? `1${chars.join("")}` : chars.join("")
}

/**
 * Parses text typed or pasted into an amount field into whole minor units.
 * Commas and currency symbols are ignored, and extra decimal places round half up.
 */
export function parseAmountInput(
  raw: string,
  currency: string
): AmountParseResult {
  const cleaned = raw.trim().replace(CURRENCY_SYMBOLS, "").replace(/,/g, "")

  if (cleaned === "") {
    return { ok: false, error: "Enter an amount" }
  }

  if (cleaned.startsWith("-")) {
    return { ok: false, error: "Amount must be zero or more" }
  }

  if (!/^\d*(\.\d*)?$/.test(cleaned) || cleaned === "." || cleaned === "") {
    return { ok: false, error: "Enter a valid number" }
  }

  const normalized = cleaned.startsWith(".") ? `0${cleaned}` : cleaned
  const [whole = "0", fraction = ""] = normalized.split(".")
  const decimals = currencyDecimals(currency)

  if (whole.length > MAX_DIGITS) {
    return { ok: false, error: "Amount is too large" }
  }

  const padded = fraction.padEnd(decimals, "0")
  let digits = `${whole}${padded.slice(0, decimals)}`
  if (padded.length > decimals && Number(padded[decimals]) >= 5) {
    digits = roundUpDigits(digits)
  }

  const trimmed = digits.replace(/^0+(?=\d)/, "")
  if (trimmed.length > MAX_DIGITS) {
    return { ok: false, error: "Amount is too large" }
  }

  const value = Number(trimmed)
  if (!Number.isSafeInteger(value)) {
    return { ok: false, error: "Amount is too large" }
  }

  return { ok: true, amountMinor: value }
}
