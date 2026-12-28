export const SAMPLE_CURRENCY = "INR"

export interface SampleCategory {
  key: string
  name: string
  icon: string
  color: number
}

export const CATEGORIES: Record<string, SampleCategory> = {
  food: { key: "food", name: "Food", icon: "food", color: 1 },
  transport: {
    key: "transport",
    name: "Transport",
    icon: "transport",
    color: 2,
  },
  rent: { key: "rent", name: "Rent", icon: "rent", color: 3 },
  bills: { key: "bills", name: "Bills", icon: "bills", color: 4 },
  shopping: { key: "shopping", name: "Shopping", icon: "shopping", color: 5 },
  entertainment: {
    key: "entertainment",
    name: "Entertainment",
    icon: "entertainment",
    color: 6,
  },
  salary: { key: "salary", name: "Salary", icon: "salary", color: 1 },
  other: { key: "other", name: "Other", icon: "other", color: 9 },
}

export interface SampleAccount {
  id: string
  name: string
  kind: string
  balanceMinor: number
  icon: string
  color: number
}

export const ACCOUNTS: SampleAccount[] = [
  {
    id: "hdfc",
    name: "HDFC Savings",
    kind: "Bank account",
    balanceMinor: 12450000,
    icon: "rent",
    color: 2,
  },
  {
    id: "cash",
    name: "Cash",
    kind: "Wallet",
    balanceMinor: 482000,
    icon: "shopping",
    color: 7,
  },
  {
    id: "card",
    name: "Credit card",
    kind: "Card",
    balanceMinor: -845000,
    icon: "bills",
    color: 5,
  },
]

export interface SampleTransaction {
  id: string
  date: string
  merchant: string
  category: keyof typeof CATEGORIES
  accountId: string
  amountMinor: number
}

export const TRANSACTIONS: SampleTransaction[] = [
  {
    id: "t1",
    date: "2026-12-28",
    merchant: "Swiggy Instamart",
    category: "food",
    accountId: "hdfc",
    amountMinor: -128450,
  },
  {
    id: "t2",
    date: "2026-12-28",
    merchant: "Metro card recharge",
    category: "transport",
    accountId: "hdfc",
    amountMinor: -50000,
  },
  {
    id: "t3",
    date: "2026-12-27",
    merchant: "Salary",
    category: "salary",
    accountId: "hdfc",
    amountMinor: 8500000,
  },
  {
    id: "t4",
    date: "2026-12-27",
    merchant: "Rent",
    category: "rent",
    accountId: "hdfc",
    amountMinor: -2200000,
  },
  {
    id: "t5",
    date: "2026-12-26",
    merchant: "Third Wave Coffee",
    category: "food",
    accountId: "cash",
    amountMinor: -42000,
  },
  {
    id: "t6",
    date: "2026-12-24",
    merchant: "Electricity bill",
    category: "bills",
    accountId: "hdfc",
    amountMinor: -185000,
  },
  {
    id: "t7",
    date: "2026-12-22",
    merchant: "Amazon",
    category: "shopping",
    accountId: "card",
    amountMinor: -341000,
  },
  {
    id: "t8",
    date: "2026-12-20",
    merchant: "Movie night",
    category: "entertainment",
    accountId: "card",
    amountMinor: -76000,
  },
  {
    id: "t9",
    date: "2026-12-18",
    merchant: "Freelance design",
    category: "other",
    accountId: "hdfc",
    amountMinor: 1200000,
  },
]

export interface SampleBudget {
  category: keyof typeof CATEGORIES
  limitMinor: number
}

export const BUDGETS: SampleBudget[] = [
  { category: "rent", limitMinor: 2200000 },
  { category: "shopping", limitMinor: 500000 },
  { category: "bills", limitMinor: 250000 },
  { category: "transport", limitMinor: 300000 },
  { category: "entertainment", limitMinor: 200000 },
  { category: "food", limitMinor: 800000 },
]

/** Money kept back for bills that are due before the next payday. */
export const PLANNED_RESERVE_MINOR = 1500000

export function incomeTotalMinor(transactions: SampleTransaction[]): number {
  return transactions
    .filter((transaction) => transaction.amountMinor > 0)
    .reduce((sum, transaction) => sum + transaction.amountMinor, 0)
}

export function spendingTotalMinor(transactions: SampleTransaction[]): number {
  return transactions
    .filter((transaction) => transaction.amountMinor < 0)
    .reduce((sum, transaction) => sum - transaction.amountMinor, 0)
}

export function spentByCategoryMinor(
  transactions: SampleTransaction[],
  category: keyof typeof CATEGORIES
): number {
  return transactions
    .filter(
      (transaction) =>
        transaction.category === category && transaction.amountMinor < 0
    )
    .reduce((sum, transaction) => sum - transaction.amountMinor, 0)
}

export function accountName(accountId: string): string {
  return ACCOUNTS.find((account) => account.id === accountId)?.name ?? "Account"
}

export function totalBalanceMinor(accounts: SampleAccount[]): number {
  return accounts.reduce((sum, account) => sum + account.balanceMinor, 0)
}

export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00`))
}

export function groupTransactionsByDate(
  transactions: SampleTransaction[]
): { date: string; items: SampleTransaction[] }[] {
  const groups = new Map<string, SampleTransaction[]>()
  for (const transaction of [...transactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  )) {
    const existing = groups.get(transaction.date)
    if (existing) existing.push(transaction)
    else groups.set(transaction.date, [transaction])
  }
  return [...groups.entries()].map(([date, items]) => ({ date, items }))
}
