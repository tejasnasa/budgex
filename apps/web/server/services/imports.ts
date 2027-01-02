import { createHash } from "node:crypto"
import {
  applyRulesToCandidate,
  formatCalendarDate,
  isValidCalendarDate,
  parseAmountInput,
  parseCsv,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"
import { ensurePayee } from "./payees-tags"
import { listRules } from "./rules"
import { parseCalendarDate } from "./transactions"

export interface CsvColumnMapping {
  dateColumn: number
  amountColumn: number
  payeeColumn?: number | null
  noteColumn?: number | null
  hasHeader?: boolean
}

export interface ParsedImportRow {
  rowIndex: number
  date: string
  type: "EXPENSE" | "INCOME"
  amount: bigint
  payeeName: string | null
  note: string | null
  error: string | null
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (isValidCalendarDate(trimmed)) return trimmed
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed)
  if (dmy) {
    const candidate = `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`
    if (isValidCalendarDate(candidate)) return candidate
  }
  return null
}

export function hashCsvContent(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex")
}

export function parseImportRows(
  csvText: string,
  currency: string,
  mapping: CsvColumnMapping
): ParsedImportRow[] {
  const matrix = parseCsv(csvText)
  const start = mapping.hasHeader === false ? 0 : 1
  const out: ParsedImportRow[] = []

  for (let i = start; i < matrix.length; i += 1) {
    const row = matrix[i]!
    const rawDate = row[mapping.dateColumn] ?? ""
    const rawAmount = (row[mapping.amountColumn] ?? "").trim()
    const rawPayee =
      mapping.payeeColumn !== null && mapping.payeeColumn !== undefined
        ? (row[mapping.payeeColumn] ?? "").trim()
        : ""
    const rawNote =
      mapping.noteColumn !== null && mapping.noteColumn !== undefined
        ? (row[mapping.noteColumn] ?? "").trim()
        : ""

    const date = normalizeDate(rawDate)
    if (!date) {
      out.push({
        rowIndex: i,
        date: rawDate,
        type: "EXPENSE",
        amount: BigInt(0),
        payeeName: rawPayee || null,
        note: rawNote || null,
        error: `Invalid date: ${rawDate || "(empty)"}`,
      })
      continue
    }

    const cleanedAmount = rawAmount.replace(/[₹$€£,\s]/g, "")
    const isNegative = cleanedAmount.startsWith("-")
    const unsigned = isNegative ? cleanedAmount.slice(1) : cleanedAmount
    const parsed = parseAmountInput(unsigned, currency)
    if (!parsed.ok || parsed.amountMinor <= 0) {
      out.push({
        rowIndex: i,
        date,
        type: "EXPENSE",
        amount: BigInt(0),
        payeeName: rawPayee || null,
        note: rawNote || null,
        error: `Invalid amount: ${rawAmount || "(empty)"}`,
      })
      continue
    }

    out.push({
      rowIndex: i,
      date,
      type: isNegative ? "EXPENSE" : "INCOME",
      amount: BigInt(parsed.amountMinor),
      payeeName: rawPayee || null,
      note: rawNote || null,
      error: null,
    })
  }

  return out
}

export async function listImportBatches(ctx: ServiceContext) {
  return getDb().importBatch.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: { createdAt: "desc" },
    take: 50,
  })
}

export async function importCsvTransactions(
  ctx: ServiceContext,
  input: {
    fileName: string
    csvText: string
    accountId: string
    defaultExpenseCategoryId?: string | null
    defaultIncomeCategoryId?: string | null
    mapping: CsvColumnMapping
  }
) {
  assertCanWrite(ctx)
  if (!input.csvText.trim()) {
    throw new ValidationError({ file: "CSV content is empty." })
  }

  const db = getDb()
  const account = await db.financialAccount.findFirst({
    where: { id: input.accountId, workspaceId: ctx.workspaceId },
    select: { id: true, currency: true },
  })
  if (!account) throw new NotFoundError("Account not found.")

  const fileHash = hashCsvContent(input.csvText)
  const existingBatch = await db.importBatch.findFirst({
    where: { workspaceId: ctx.workspaceId, fileHash, undoneAt: null },
  })
  if (existingBatch) {
    return {
      batchId: existingBatch.id,
      duplicateFile: true,
      importedRows: 0,
      skippedRows: existingBatch.totalRows,
      totalRows: existingBatch.totalRows,
    }
  }

  const parsedRows = parseImportRows(
    input.csvText,
    account.currency,
    input.mapping
  )
  const validRows = parsedRows.filter((r) => r.error === null)
  const [rules, categories, existingTxs] = await Promise.all([
    listRules(ctx),
    db.category.findMany({
      where: { workspaceId: ctx.workspaceId, archivedAt: null },
      select: { id: true, kind: true },
    }),
    db.transaction.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        accountId: account.id,
        deletedAt: null,
      },
      select: {
        date: true,
        amount: true,
        type: true,
        payee: { select: { name: true } },
      },
      take: 10000,
    }),
  ])

  const fallbackExpense =
    input.defaultExpenseCategoryId ??
    categories.find((c) => c.kind === "EXPENSE")?.id ??
    null
  const fallbackIncome =
    input.defaultIncomeCategoryId ??
    categories.find((c) => c.kind === "INCOME")?.id ??
    null

  const seenKeys = new Set(
    existingTxs.map(
      (t) =>
        `${formatCalendarDate(t.date)}|${t.type}|${t.amount.toString()}|${(t.payee?.name ?? "").toLowerCase().trim()}`
    )
  )

  const batch = await db.importBatch.upsert({
    where: {
      workspaceId_fileHash: {
        workspaceId: ctx.workspaceId,
        fileHash,
      },
    },
    create: {
      workspaceId: ctx.workspaceId,
      fileName: input.fileName.trim() || "import.csv",
      fileHash,
      accountId: account.id,
      totalRows: parsedRows.length,
      importedRows: 0,
      skippedRows: 0,
    },
    update: {
      fileName: input.fileName.trim() || "import.csv",
      accountId: account.id,
      totalRows: parsedRows.length,
      importedRows: 0,
      skippedRows: 0,
      undoneAt: null,
    },
  })

  let importedRows = 0
  let skippedRows = parsedRows.length - validRows.length

  for (const row of validRows) {
    const matched = applyRulesToCandidate(rules, {
      payeeName: row.payeeName,
      note: row.note,
    })
    const finalPayeeName = matched.payeeName ?? row.payeeName
    const key = `${row.date}|${row.type}|${row.amount.toString()}|${(finalPayeeName ?? "").toLowerCase().trim()}`
    if (seenKeys.has(key)) {
      skippedRows += 1
      continue
    }
    seenKeys.add(key)

    const payee = finalPayeeName ? await ensurePayee(ctx, finalPayeeName) : null
    const categoryId =
      matched.categoryId ??
      (row.type === "EXPENSE" ? fallbackExpense : fallbackIncome)

    await db.transaction.create({
      data: {
        workspaceId: ctx.workspaceId,
        accountId: account.id,
        type: row.type,
        amount: row.amount,
        currency: account.currency,
        homeAmount: row.amount,
        date: parseCalendarDate(row.date),
        payeeId: payee?.id ?? null,
        note: row.note,
        status: "POSTED",
        importId: batch.id,
        createdById: ctx.userId,
        ...(categoryId
          ? { splits: { create: [{ categoryId, amount: row.amount }] } }
          : {}),
      },
    })
    importedRows += 1
  }

  await db.importBatch.update({
    where: { id: batch.id },
    data: { importedRows, skippedRows },
  })

  return {
    batchId: batch.id,
    duplicateFile: false,
    importedRows,
    skippedRows,
    totalRows: parsedRows.length,
  }
}

export async function undoImportBatch(ctx: ServiceContext, batchId: string) {
  assertCanWrite(ctx)
  const db = getDb()
  const batch = await db.importBatch.findFirst({
    where: { id: batchId, workspaceId: ctx.workspaceId },
  })
  if (!batch) throw new NotFoundError("Import batch not found.")

  const now = new Date()
  const [txUpdate] = await db.$transaction([
    db.transaction.updateMany({
      where: {
        workspaceId: ctx.workspaceId,
        importId: batch.id,
        deletedAt: null,
      },
      data: { deletedAt: now },
    }),
    db.importBatch.update({
      where: { id: batch.id },
      data: { undoneAt: now },
    }),
  ])

  return { batchId: batch.id, removedTransactions: txUpdate.count }
}
