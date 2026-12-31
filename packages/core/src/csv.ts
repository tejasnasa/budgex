/**
 * Parses RFC-4180-style CSV text into rows of string cells.
 * Handles CRLF/LF line endings, quoted fields with embedded commas/newlines,
 * and escaped double quotes ("").
 */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false
  let i = 0

  // Strip UTF-8 BOM if present
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input

  while (i < text.length) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      cell += ch
      i += 1
      continue
    }

    if (ch === '"') {
      inQuotes = true
      i += 1
      continue
    }
    if (ch === ",") {
      row.push(cell)
      cell = ""
      i += 1
      continue
    }
    if (ch === "\r" && text[i + 1] === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      i += 2
      continue
    }
    if (ch === "\n" || ch === "\r") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      i += 1
      continue
    }
    cell += ch
    i += 1
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  return rows.filter((r) => r.some((value) => value.trim().length > 0))
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/

/**
 * Escapes a single CSV cell and neutralizes spreadsheet formula injection
 * (cells starting with =, +, -, @, tab, or CR get a leading apostrophe).
 */
export function escapeCsvCell(value: string | number | bigint | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value)
  const neutralized = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}

export function serializeCsv(
  headers: string[],
  rows: Array<Array<string | number | bigint | null | undefined>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ]
  return `${lines.join("\n")}\n`
}
