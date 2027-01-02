import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { getDb } from "@/server/db"
import { getAccountWithBalance } from "@/server/services/accounts"
import {
  exportTransactionsCsv,
  exportWorkspaceJson,
} from "@/server/services/exports"
import {
  importCsvTransactions,
  undoImportBatch,
} from "@/server/services/imports"
import {
  applyRulesToPastTransactions,
  createRule,
  previewRuleMatches,
} from "@/server/services/rules"

import {
  createTestUser,
  setupTestDatabase,
  type TestDatabase,
} from "./helpers/database"

let db: TestDatabase

beforeAll(async () => {
  db = await setupTestDatabase()
})

afterAll(async () => {
  await db?.cleanup()
})

describe("CSV import, rules, and exports", () => {
  it("applies rules, skips duplicate re-imports, undoes cleanly, and exports safely", async () => {
    const user = await createTestUser({ name: "Import User" })
    const prisma = getDb()
    const account = await prisma.financialAccount.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Cash" },
    })
    const food = await prisma.category.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Food" },
    })

    await createRule(user.ctx, {
      name: "Swiggy is Food",
      priority: 10,
      condition: { field: "payee", operator: "contains", value: "swiggy" },
      action: { categoryId: food.id, payeeName: "Swiggy" },
    })

    const csv = [
      "Date,Amount,Payee,Note",
      "2026-12-01,-450.50,Swiggy Bangalore,Dinner",
      "2026-12-02,1000.00,Employer,=SUM(A1:A2)",
    ].join("\n")

    const initialBalance = (await getAccountWithBalance(user.ctx, account.id))
      .balance

    const first = await importCsvTransactions(user.ctx, {
      fileName: "december.csv",
      csvText: csv,
      accountId: account.id,
      mapping: {
        dateColumn: 0,
        amountColumn: 1,
        payeeColumn: 2,
        noteColumn: 3,
      },
    })
    expect(first.duplicateFile).toBe(false)
    expect(first.importedRows).toBe(2)
    expect(first.skippedRows).toBe(0)

    // Importing the exact same file again adds nothing
    const second = await importCsvTransactions(user.ctx, {
      fileName: "december.csv",
      csvText: csv,
      accountId: account.id,
      mapping: {
        dateColumn: 0,
        amountColumn: 1,
        payeeColumn: 2,
        noteColumn: 3,
      },
    })
    expect(second.duplicateFile).toBe(true)
    expect(second.importedRows).toBe(0)

    // Rule match preview
    const preview = await previewRuleMatches(user.ctx, {
      field: "payee",
      operator: "contains",
      value: "swiggy",
    })
    expect(preview.count).toBe(1)

    // Apply rules to past transactions is idempotent
    const applied = await applyRulesToPastTransactions(user.ctx)
    expect(applied.updated).toBe(0)

    // CSV export neutralizes formula cells
    const exportedCsv = await exportTransactionsCsv(user.ctx)
    expect(exportedCsv).toContain("'=SUM(A1:A2)")

    // JSON backup contains workspace data
    const backup = JSON.parse(await exportWorkspaceJson(user.ctx)) as {
      version: number
      transactions: unknown[]
      rules: unknown[]
    }
    expect(backup.version).toBe(1)
    expect(backup.transactions.length).toBe(2)
    expect(backup.rules.length).toBe(1)

    // Undo restores exact balance
    const undone = await undoImportBatch(user.ctx, first.batchId)
    expect(undone.removedTransactions).toBe(2)
    const afterUndoBalance = (await getAccountWithBalance(user.ctx, account.id))
      .balance
    expect(afterUndoBalance).toBe(initialBalance)
  })
})
