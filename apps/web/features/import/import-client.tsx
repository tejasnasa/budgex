"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  RiAddLine,
  RiDeleteBinLine,
  RiDownloadLine,
  RiUploadLine,
} from "@remixicon/react"

import { parseCsv, type RuleOperator } from "@budgex/core"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  applyRulesAction,
  createRuleAction,
  deleteRuleAction,
  importCsvAction,
  previewRuleMatchesAction,
  undoImportBatchAction,
} from "./actions"

export interface ImportBatchDto {
  id: string
  fileName: string
  totalRows: number
  importedRows: number
  skippedRows: number
  undoneAt: string | null
  createdAt: string
}

export interface RuleDto {
  id: string
  name: string
  priority: number
  active: boolean
  field: "payee" | "note"
  operator: RuleOperator
  value: string
  categoryId: string | null
  categoryName: string | null
  payeeName: string | null
}

export function ImportClient({
  accounts,
  categories,
  batches,
  rules,
}: {
  accounts: Array<{ id: string; name: string; currency: string }>
  categories: Array<{ id: string; name: string }>
  batches: ImportBatchDto[]
  rules: RuleDto[]
}) {
  const router = useRouter()
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "")
  const [fileName, setFileName] = React.useState("statement.csv")
  const [csvText, setCsvText] = React.useState("")
  const [dateCol, setDateCol] = React.useState(0)
  const [amountCol, setAmountCol] = React.useState(1)
  const [payeeCol, setPayeeCol] = React.useState(2)
  const [noteCol, setNoteCol] = React.useState(3)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  // Rule form state
  const [ruleName, setRuleName] = React.useState("")
  const [ruleField, setRuleField] = React.useState<"payee" | "note">("payee")
  const [ruleOp, setRuleOp] = React.useState<RuleOperator>("contains")
  const [ruleValue, setRuleValue] = React.useState("")
  const [ruleCatId, setRuleCatId] = React.useState(categories[0]?.id ?? "")
  const [previewCount, setPreviewCount] = React.useState<number | null>(null)

  const previewRows = React.useMemo(() => {
    if (!csvText.trim()) return []
    return parseCsv(csvText).slice(0, 6)
  }, [csvText])

  const headers = previewRows[0] ?? []

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const text = await file.text()
    setCsvText(text)
    setNotice(null)
  }

  async function handleImport() {
    if (!csvText.trim() || !accountId) {
      setNotice("Choose a CSV file and target account first.")
      return
    }
    setPending(true)
    setNotice(null)
    const res = await importCsvAction({
      fileName,
      csvText,
      accountId,
      mapping: {
        dateColumn: dateCol,
        amountColumn: amountCol,
        payeeColumn: payeeCol >= 0 ? payeeCol : null,
        noteColumn: noteCol >= 0 ? noteCol : null,
        hasHeader: true,
      },
    })
    setPending(false)
    if (!res.ok || !res.data) {
      setNotice(res.message ?? "Could not import CSV.")
      return
    }
    if (res.data.duplicateFile) {
      setNotice(
        "This exact file was already imported; no rows were duplicated."
      )
    } else {
      setNotice(
        `Imported ${res.data.importedRows} row(s), skipped ${res.data.skippedRows}.`
      )
      setCsvText("")
    }
    router.refresh()
  }

  async function handlePreviewRule() {
    if (!ruleValue.trim()) return
    const res = await previewRuleMatchesAction({
      field: ruleField,
      operator: ruleOp,
      value: ruleValue.trim(),
    })
    if (res.ok && res.data) {
      setPreviewCount(res.data.count)
    }
  }

  async function handleCreateRule(event: React.FormEvent) {
    event.preventDefault()
    if (!ruleName.trim() || !ruleValue.trim()) return
    setPending(true)
    const res = await createRuleAction({
      name: ruleName.trim(),
      field: ruleField,
      operator: ruleOp,
      value: ruleValue.trim(),
      categoryId: ruleCatId || null,
    })
    setPending(false)
    if (!res.ok) {
      setNotice(res.message ?? "Could not create rule.")
      return
    }
    setRuleName("")
    setRuleValue("")
    setPreviewCount(null)
    router.refresh()
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Import
          </h1>
          <p className="text-sm text-muted-foreground">
            Import CSV statements, automate categorization rules, and export
            backups.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              window.location.assign("/api/export/csv")
            }}
          >
            <RiDownloadLine className="size-4" aria-hidden />
            Export CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              window.location.assign("/api/export/json")
            }}
          >
            <RiDownloadLine className="size-4" aria-hidden />
            Backup JSON
          </Button>
        </div>
      </div>

      {notice ? (
        <p
          role="status"
          className="border border-border bg-card px-4 py-2 text-sm"
        >
          {notice}
        </p>
      ) : null}

      <section className="space-y-4 border border-border bg-card p-4">
        <h2 className="font-heading text-lg font-semibold">
          CSV Statement Import
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="import-account">Target account</Label>
            <select
              id="import-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="h-9 w-full border border-input bg-background px-3 text-sm"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-file">CSV file</Label>
            <Input
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
            />
          </div>
        </div>

        {headers.length > 0 ? (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="map-date">Date column</Label>
                <select
                  id="map-date"
                  value={dateCol}
                  onChange={(e) => setDateCol(Number(e.target.value))}
                  className="h-9 w-full border border-input bg-background px-2 text-sm"
                >
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {i + 1}: {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="map-amount">Amount column</Label>
                <select
                  id="map-amount"
                  value={amountCol}
                  onChange={(e) => setAmountCol(Number(e.target.value))}
                  className="h-9 w-full border border-input bg-background px-2 text-sm"
                >
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {i + 1}: {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="map-payee">Payee column</Label>
                <select
                  id="map-payee"
                  value={payeeCol}
                  onChange={(e) => setPayeeCol(Number(e.target.value))}
                  className="h-9 w-full border border-input bg-background px-2 text-sm"
                >
                  <option value={-1}>None</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {i + 1}: {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="map-note">Note column</Label>
                <select
                  id="map-note"
                  value={noteCol}
                  onChange={(e) => setNoteCol(Number(e.target.value))}
                  className="h-9 w-full border border-input bg-background px-2 text-sm"
                >
                  <option value={-1}>None</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {i + 1}: {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-border bg-muted/40">
                  <tr>
                    {headers.map((h, i) => (
                      <th key={i} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {previewRows.slice(1).map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3 py-1.5 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Button disabled={pending} onClick={handleImport}>
              <RiUploadLine className="size-4" aria-hidden />
              Import statement
            </Button>
          </>
        ) : null}

        {batches.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Recent imports
            </h3>
            <div className="divide-y divide-border border border-border">
              {batches.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">{b.fileName}</span>{" "}
                    <span className="text-xs text-muted-foreground">
                      · {b.importedRows} imported, {b.skippedRows} skipped
                      {b.undoneAt ? " · Undone" : ""}
                    </span>
                  </div>
                  {!b.undoneAt ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const res = await undoImportBatchAction(b.id)
                        if (res.ok && res.data) {
                          setNotice(
                            `Undid import (${res.data.removedTransactions} transaction(s) removed).`
                          )
                          router.refresh()
                        }
                      }}
                    >
                      Undo import
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="space-y-4 border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold">Rules</h2>
          {rules.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const res = await applyRulesAction()
                if (res.ok && res.data) {
                  setNotice(
                    `Applied rules to ${res.data.updated} past transaction(s).`
                  )
                  router.refresh()
                }
              }}
            >
              Run on past transactions
            </Button>
          ) : null}
        </div>

        <form onSubmit={handleCreateRule} className="grid gap-3 sm:grid-cols-5">
          <Input
            aria-label="Rule name"
            placeholder="Rule name (e.g. Swiggy food)"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            required
          />
          <select
            aria-label="Match field"
            value={ruleField}
            onChange={(e) => setRuleField(e.target.value as "payee" | "note")}
            className="h-9 border border-input bg-background px-2 text-sm"
          >
            <option value="payee">Payee</option>
            <option value="note">Note</option>
          </select>
          <select
            aria-label="Match operator"
            value={ruleOp}
            onChange={(e) => setRuleOp(e.target.value as RuleOperator)}
            className="h-9 border border-input bg-background px-2 text-sm"
          >
            <option value="contains">contains</option>
            <option value="startsWith">starts with</option>
            <option value="equals">equals</option>
          </select>
          <Input
            aria-label="Match text"
            placeholder="Swiggy"
            value={ruleValue}
            onChange={(e) => setRuleValue(e.target.value)}
            required
          />
          <select
            aria-label="Assign category"
            value={ruleCatId}
            onChange={(e) => setRuleCatId(e.target.value)}
            className="h-9 border border-input bg-background px-2 text-sm"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePreviewRule}
            >
              Preview matches
            </Button>
            {previewCount !== null ? (
              <span className="text-xs text-muted-foreground">
                Matches {previewCount} existing transaction(s).
              </span>
            ) : null}
            <Button
              type="submit"
              size="sm"
              disabled={pending}
              className="ml-auto"
            >
              <RiAddLine className="size-4" aria-hidden />
              Add rule
            </Button>
          </div>
        </form>

        {rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No rules yet. Create one to auto-categorize imports and past
            transactions.
          </p>
        ) : (
          <div className="divide-y divide-border border border-border">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium">{r.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    · If {r.field} {r.operator} &ldquo;{r.value}&rdquo; →{" "}
                    {r.categoryName ?? r.payeeName}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete rule ${r.name}`}
                  onClick={async () => {
                    await deleteRuleAction(r.id)
                    router.refresh()
                  }}
                >
                  <RiDeleteBinLine
                    className="size-4 text-negative"
                    aria-hidden
                  />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
