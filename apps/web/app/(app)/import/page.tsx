import { ImportClient } from "@/features/import/import-client"
import { requireActiveContext } from "@/server/page-auth"
import { listAccounts } from "@/server/services/accounts"
import { listCategories } from "@/server/services/categories"
import { listImportBatches } from "@/server/services/imports"
import { listRules } from "@/server/services/rules"

export default async function ImportPage() {
  const { ctx } = await requireActiveContext()
  const [accounts, categories, batches, rules] = await Promise.all([
    listAccounts(ctx),
    listCategories(ctx),
    listImportBatches(ctx),
    listRules(ctx),
  ])

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]))

  return (
    <ImportClient
      accounts={accounts.map((a) => ({
        id: a.id,
        name: a.name,
        currency: a.currency,
      }))}
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      batches={batches.map((b) => ({
        id: b.id,
        fileName: b.fileName,
        totalRows: b.totalRows,
        importedRows: b.importedRows,
        skippedRows: b.skippedRows,
        undoneAt: b.undoneAt ? b.undoneAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
      }))}
      rules={rules.map((r) => ({
        id: r.id,
        name: r.name,
        priority: r.priority,
        active: r.active,
        field: r.condition.field,
        operator: r.condition.operator,
        value: r.condition.value,
        categoryId: r.action.categoryId ?? null,
        categoryName: r.action.categoryId
          ? (categoryNameById.get(r.action.categoryId) ?? null)
          : null,
        payeeName: r.action.payeeName ?? null,
      }))}
    />
  )
}
