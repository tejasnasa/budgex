import { formatCalendarDate, todayInTimezone } from "@budgex/core"

import { BillsClient } from "@/features/planning/bills-client"
import { requireActiveContext } from "@/server/page-auth"
import { listAccounts } from "@/server/services/accounts"
import { listCategories } from "@/server/services/categories"
import {
  listBillOccurrences,
  listRecurringRules,
  listSubscriptions,
} from "@/server/services/recurring"

export default async function BillsPage() {
  const { ctx, workspace } = await requireActiveContext()
  const today = todayInTimezone(workspace.timezone)

  const [bills, rules, subs, accounts, categories] = await Promise.all([
    listBillOccurrences(ctx, { referenceDate: today }),
    listRecurringRules(ctx),
    listSubscriptions(ctx),
    listAccounts(ctx),
    listCategories(ctx),
  ])

  return (
    <BillsClient
      homeCurrency={workspace.homeCurrency}
      today={today}
      accounts={accounts.map((a) => ({
        id: a.id,
        name: a.name,
        currency: a.currency,
      }))}
      categories={categories
        .filter((c) => c.kind === "EXPENSE")
        .map((c) => ({ id: c.id, name: c.name }))}
      bills={bills.map((b) => ({
        id: b.id,
        ruleId: b.ruleId,
        ruleName: b.ruleName,
        type: b.type,
        currency: b.currency,
        amount: Number(b.amount),
        dueDate: b.dueDate,
        status: b.status,
        accountName: b.accountName,
        categoryName: b.categoryName,
      }))}
      rules={rules.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        currency: r.currency,
        amount: Number(r.amount),
        frequency: r.frequency,
        anchorDate: formatCalendarDate(r.anchorDate),
        autoPost: r.autoPost,
        active: r.active,
        accountName: r.account.name,
        categoryName: r.category?.name ?? null,
      }))}
      confirmedSubscriptions={subs.confirmed.map((s) => ({
        id: s.id,
        payeeName: s.payeeName,
        currency: s.currency,
        amount: Number(s.amount),
        frequency: s.frequency,
        nextDueDate: s.nextDueDate,
        active: s.active,
      }))}
      suggestions={subs.suggestions.map((s) => ({
        key: s.key,
        payeeName: s.payeeName,
        currency: s.currency,
        frequency: s.frequency,
        latestAmount: Number(s.latestAmount),
        yearlyEstimate: Number(s.yearlyEstimate),
        priceIncreased: s.priceIncreased,
        nextExpectedDate: s.nextExpectedDate,
        occurrences: s.occurrences,
      }))}
      yearlySubscriptionTotal={Number(subs.yearlyTotal)}
    />
  )
}
