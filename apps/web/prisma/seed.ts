import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { config as loadDotenv } from "dotenv"

const localEnv = resolve(process.cwd(), "../../.env")
loadDotenv({
  path: existsSync(localEnv) ? localEnv : resolve(process.cwd(), ".env"),
  quiet: true,
})

// The demo account is local-only; never send its verification mail through a
// live provider.
delete process.env.RESEND_API_KEY

const DEMO_EMAIL = "demo@example.com"
const DEMO_PASSWORD = "BudgexDemo!2026"
const DEMO_NAME = "Demo Ledger"

async function seedDatabase(): Promise<{ createdUser: boolean }> {
  // Imported after dotenv so the validated environment sees the root .env.
  const { getAuth } = await import("../server/auth")
  const { getDb, disconnectDb } = await import("../server/db")
  const { createTransaction } = await import("../server/services/transactions")
  const { provisionPersonalWorkspace } =
    await import("../server/services/workspaces")

  const db = getDb()
  let createdUser = false
  let user = await db.user.findUnique({ where: { email: DEMO_EMAIL } })

  if (!user) {
    await getAuth().api.signUpEmail({
      body: {
        name: DEMO_NAME,
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        callbackURL: "/verify",
      },
    })
    await db.user.update({
      where: { email: DEMO_EMAIL },
      data: { emailVerified: true },
    })
    user = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL } })
    createdUser = true
  } else if (!user.emailVerified) {
    user = await db.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
    })
  }

  const membership = await db.member.findFirst({
    where: { userId: user.id },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  })
  const workspace =
    membership?.workspace ??
    (await db.$transaction((tx) =>
      provisionPersonalWorkspace(tx, { id: user.id, name: user.name })
    ))

  if (!workspace.onboardingCompletedAt) {
    await db.workspace.update({
      where: { id: workspace.id },
      data: { onboardingCompletedAt: new Date() },
    })
  }

  const ctx = {
    userId: user.id,
    workspaceId: workspace.id,
    role: "OWNER" as const,
  }

  const existingTransactions = await db.transaction.count({
    where: { workspaceId: workspace.id },
  })
  if (existingTransactions > 0) {
    await disconnectDb()
    return { createdUser }
  }

  const categories = await db.category.findMany({
    where: { workspaceId: workspace.id },
    select: { id: true, name: true },
  })
  const categoryId = (name: string) => {
    const found = categories.find((category) => category.name === name)
    if (!found) throw new Error(`Seed category missing: ${name}`)
    return found.id
  }

  let cashAccount = await db.financialAccount.findFirst({
    where: { workspaceId: workspace.id, name: "Cash" },
  })
  cashAccount ??= await db.financialAccount.create({
    data: {
      workspaceId: workspace.id,
      name: "Cash",
      type: "CASH",
      currency: workspace.homeCurrency,
      openingBalance: BigInt(0),
    },
  })
  const bankAccount =
    (await db.financialAccount.findFirst({
      where: { workspaceId: workspace.id, name: "Bank" },
    })) ??
    (await db.financialAccount.create({
      data: {
        workspaceId: workspace.id,
        name: "Bank",
        type: "BANK",
        currency: workspace.homeCurrency,
        openingBalance: BigInt(0),
      },
    }))

  async function ensurePayee(name: string): Promise<string> {
    const existing = await db.payee.findFirst({
      where: { workspaceId: workspace.id, name },
    })
    if (existing) return existing.id
    const created = await db.payee.create({
      data: { workspaceId: workspace.id, name },
    })
    return created.id
  }

  const seedEntries = [
    {
      accountId: bankAccount.id,
      type: "INCOME" as const,
      amount: BigInt(8500000),
      date: "2026-12-01",
      payee: "Acme Studio",
      note: "December salary",
      splits: [{ category: "Salary", amount: BigInt(8500000) }],
    },
    {
      accountId: bankAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(2200000),
      date: "2026-12-02",
      payee: "Greenwood Apartments",
      note: "Monthly rent",
      splits: [{ category: "Rent", amount: BigInt(2200000) }],
    },
    {
      accountId: bankAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(185000),
      date: "2026-12-04",
      payee: "Fresh Basket",
      note: "Weekly groceries",
      splits: [{ category: "Groceries", amount: BigInt(185000) }],
    },
    {
      accountId: cashAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(42000),
      date: "2026-12-06",
      payee: "Corner Cafe",
      note: "Lunch with the team",
      splits: [{ category: "Food", amount: BigInt(42000) }],
    },
    {
      accountId: bankAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(154000),
      date: "2026-12-08",
      payee: "City Power",
      note: "Electricity and internet",
      splits: [
        { category: "Bills", amount: BigInt(104000) },
        { category: "Bills", amount: BigInt(50000) },
      ],
    },
    {
      accountId: cashAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(9500),
      date: "2026-12-10",
      payee: "Metro Card",
      note: "Commute top-up",
      splits: [{ category: "Transport", amount: BigInt(9500) }],
    },
    {
      accountId: bankAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(320000),
      date: "2026-12-14",
      payee: "Studio Supply",
      note: "Home desk lamp",
      splits: [{ category: "Shopping", amount: BigInt(320000) }],
    },
    {
      accountId: bankAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(120000),
      date: "2026-12-18",
      payee: "Wellness Pharmacy",
      note: "Monthly medicines",
      splits: [{ category: "Health", amount: BigInt(120000) }],
    },
    {
      accountId: cashAccount.id,
      type: "EXPENSE" as const,
      amount: BigInt(60000),
      date: "2026-12-21",
      payee: "Picture House",
      note: "Weekend movie",
      splits: [{ category: "Entertainment", amount: BigInt(60000) }],
    },
  ]

  for (const entry of seedEntries) {
    const payeeId = await ensurePayee(entry.payee)
    await createTransaction(ctx, {
      accountId: entry.accountId,
      type: entry.type,
      amount: entry.amount,
      currency: workspace.homeCurrency,
      homeAmount: entry.amount,
      date: entry.date,
      payeeId,
      note: entry.note,
      splits: entry.splits.map((split) => ({
        categoryId: categoryId(split.category),
        amount: split.amount,
      })),
    })
  }

  const month = new Date("2026-12-01T00:00:00.000Z")
  const budgetSeeds = [
    { category: "Food", limit: BigInt(600000) },
    { category: "Groceries", limit: BigInt(1500000) },
    { category: "Transport", limit: BigInt(400000) },
    { category: "Shopping", limit: BigInt(500000) },
    { category: "Entertainment", limit: BigInt(300000) },
  ]
  for (const budget of budgetSeeds) {
    const id = categoryId(budget.category)
    await db.budget.upsert({
      where: { categoryId_month: { categoryId: id, month } },
      create: {
        workspaceId: workspace.id,
        categoryId: id,
        month,
        limit: budget.limit,
      },
      update: { limit: budget.limit, rollover: false },
    })
  }

  await disconnectDb()
  return { createdUser }
}

const invokedPath = process.argv[1]
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  seedDatabase()
    .then(() => {
      console.log(
        `Seed complete. Demo sign-in: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`
      )
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}

export { DEMO_EMAIL, DEMO_NAME, DEMO_PASSWORD, seedDatabase }
