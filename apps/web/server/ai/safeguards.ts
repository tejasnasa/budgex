/**
 * Pure safeguards for AI prompts and outputs.
 */

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
const LONG_DIGITS_RE = /\b\d{8,}\b/g

export function redactPiiForAi(text: string): string {
  return text.replace(EMAIL_RE, "[email]").replace(LONG_DIGITS_RE, "[number]")
}

/**
 * Extracts numeric tokens from generated text and verifies that every number
 * is present in the allowed computed set (within rounding tolerance).
 */
export function verifyGroundedNumbers(
  text: string,
  allowedNumbers: number[]
): { ok: true } | { ok: false; ungrounded: number[] } {
  const matches = text.match(/\b\d[\d,]*(?:\.\d+)?\b/g) ?? []
  const normalizedAllowed = allowedNumbers.map((n) => Math.abs(n))
  const ungrounded: number[] = []

  for (const raw of matches) {
    const num = Math.abs(Number(raw.replace(/,/g, "")))
    if (!Number.isFinite(num)) continue
    // Allow small structural integers like 0, 1, 2, 3, 7, 12, 30, 90, 100
    if (num <= 12 || num === 30 || num === 90 || num === 100) continue
    const matched = normalizedAllowed.some((allowed) => {
      if (allowed === 0) return num === 0
      const diff = Math.abs(allowed - num)
      return diff <= 1 || diff / allowed <= 0.02
    })
    if (!matched) {
      ungrounded.push(num)
    }
  }

  return ungrounded.length === 0 ? { ok: true } : { ok: false, ungrounded }
}

export interface TransactionSignal {
  id: string
  date: string
  payee: string
  amountMinor: number
  categoryName: string
}

export interface OutlierFlag {
  kind: "DUPLICATE" | "OUTLIER"
  transactionId: string
  date: string
  payee: string
  amountMinor: number
  reason: string
}

/**
 * Deterministic outlier and duplicate detector. Code decides what is unusual;
 * AI may only explain the flagged items.
 */
export function detectTransactionOutliers(
  items: TransactionSignal[]
): OutlierFlag[] {
  const flags: OutlierFlag[] = []

  // Duplicate check: same payee, same amount, same or adjacent date
  const seen = new Map<string, TransactionSignal>()
  for (const item of items) {
    const key = `${item.payee.trim().toLowerCase()}|${item.amountMinor}`
    const prev = seen.get(key)
    if (prev && prev.id !== item.id) {
      const gapMs = Math.abs(
        new Date(`${item.date}T00:00:00Z`).getTime() -
          new Date(`${prev.date}T00:00:00Z`).getTime()
      )
      if (gapMs <= 2 * 86_400_000) {
        flags.push({
          kind: "DUPLICATE",
          transactionId: item.id,
          date: item.date,
          payee: item.payee,
          amountMinor: item.amountMinor,
          reason: `Matches ${prev.payee} on ${prev.date} for the exact same amount.`,
        })
      }
    }
    seen.set(key, item)
  }

  // Outlier check: amount >= 3x median for that category (minimum 4 rows)
  const byCategory = new Map<string, TransactionSignal[]>()
  for (const item of items) {
    const list = byCategory.get(item.categoryName) ?? []
    list.push(item)
    byCategory.set(item.categoryName, list)
  }
  for (const [cat, list] of byCategory) {
    if (list.length < 4) continue
    const sorted = list
      .map((x) => Math.abs(x.amountMinor))
      .sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0
    if (median <= 0) continue
    for (const item of list) {
      const absAmt = Math.abs(item.amountMinor)
      if (absAmt >= median * 3) {
        flags.push({
          kind: "OUTLIER",
          transactionId: item.id,
          date: item.date,
          payee: item.payee,
          amountMinor: item.amountMinor,
          reason: `Significantly above the typical ${cat} spend.`,
        })
      }
    }
  }

  return flags
}

/**
 * Deterministic natural-language parser for quick expense entry fallback.
 * Example: "450 lunch with Sam yesterday from HDFC"
 */
export function parseQuickEntryDeterministic(
  raw: string,
  todayIso: string,
  accountNames: string[],
  categoryNames: string[]
): {
  type: "EXPENSE" | "INCOME"
  amountText: string
  date: string
  note: string
  accountHint: string | null
  categoryHint: string | null
} {
  const lower = raw.toLowerCase()
  const amountMatch = raw.match(
    /(?:₹|rs\.?|\$|eur)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i
  )
  const amountText = amountMatch?.[1]?.replace(/,/g, "") ?? ""
  const isIncome = /\b(salary|refund|received|income|bonus|cashback)\b/i.test(
    raw
  )

  let date = todayIso
  if (/\byesterday\b/i.test(raw)) {
    const d = new Date(`${todayIso}T00:00:00.000Z`)
    d.setUTCDate(d.getUTCDate() - 1)
    date = d.toISOString().slice(0, 10)
  }

  const accountHint =
    accountNames.find((name) => lower.includes(name.toLowerCase())) ?? null
  const categoryHint =
    categoryNames.find((name) => lower.includes(name.toLowerCase())) ?? null

  return {
    type: isIncome ? "INCOME" : "EXPENSE",
    amountText,
    date,
    note: raw.trim().slice(0, 160),
    accountHint,
    categoryHint,
  }
}
