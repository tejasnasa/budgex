export type AccountTypeValue =
  | "CASH"
  | "BANK"
  | "SAVINGS"
  | "CREDIT_CARD"
  | "WALLET"
  | "INVESTMENT"
  | "LOAN"
  | "OTHER"

export type CategoryKindValue = "EXPENSE" | "INCOME"
export type TransactionTypeValue =
  | "EXPENSE"
  | "INCOME"
  | "TRANSFER"
  | "ADJUSTMENT"
export type TransactionStatusValue = "PENDING" | "POSTED"

export interface AccountDto {
  id: string
  name: string
  type: AccountTypeValue
  currency: string
  openingBalance: number
  balance: number
  archivedAt: string | null
}

export interface CategoryGroupDto {
  id: string
  name: string
}

export interface CategoryDto {
  id: string
  name: string
  kind: CategoryKindValue
  groupId: string | null
  groupName: string | null
  icon: string | null
  color: string | null
  archivedAt: string | null
}

export interface PayeeDto {
  id: string
  name: string
}

export interface TagDto {
  id: string
  name: string
}

export interface TransactionSplitDto {
  id: string
  categoryId: string
  categoryName: string
  categoryIcon: string | null
  categoryColor: string | null
  amount: number
}

export interface TransactionDto {
  id: string
  accountId: string
  accountName: string
  type: TransactionTypeValue
  amount: number
  currency: string
  homeAmount: number
  date: string
  payeeId: string | null
  payeeName: string | null
  note: string | null
  status: TransactionStatusValue
  transferId: string | null
  splits: TransactionSplitDto[]
  tags: TagDto[]
}

export interface SavedViewDto {
  id: string
  name: string
  filters: Record<string, string>
}

export interface ActionResult<T = undefined> {
  ok: boolean
  message?: string
  fields?: Record<string, string>
  data?: T
}

export function safeBigIntToNumber(value: bigint): number {
  const min = BigInt(Number.MIN_SAFE_INTEGER)
  const max = BigInt(Number.MAX_SAFE_INTEGER)
  if (value < min || value > max) {
    throw new RangeError("Amount is outside the safe integer range.")
  }
  return Number(value)
}

export const ACCOUNT_TYPE_LABELS: Record<AccountTypeValue, string> = {
  CASH: "Cash",
  BANK: "Bank",
  SAVINGS: "Savings",
  CREDIT_CARD: "Credit card",
  WALLET: "Wallet",
  INVESTMENT: "Investment",
  LOAN: "Loan",
  OTHER: "Other",
}
