import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"

export const exchangeRateInputSchema = z.object({
  base: z
    .string()
    .length(3)
    .transform((v) => v.toUpperCase()),
  quote: z
    .string()
    .length(3)
    .transform((v) => v.toUpperCase()),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rate: z.number().positive(),
  source: z.enum(["MANUAL", "FEED"]).default("MANUAL"),
})

export async function getExchangeRate(
  baseCurrency: string,
  quoteCurrency: string,
  dateStr: string
): Promise<{ rate: number; source: string; date: string } | null> {
  const base = baseCurrency.toUpperCase()
  const quote = quoteCurrency.toUpperCase()
  if (base === quote) {
    return { rate: 1, source: "IDENTITY", date: dateStr }
  }
  const targetDate = new Date(`${dateStr}T00:00:00.000Z`)
  const direct = await getDb().exchangeRate.findFirst({
    where: { base, quote, date: { lte: targetDate } },
    orderBy: { date: "desc" },
  })
  if (direct) {
    return {
      rate: Number(direct.rate),
      source: direct.source,
      date: direct.date.toISOString().slice(0, 10),
    }
  }
  const inverse = await getDb().exchangeRate.findFirst({
    where: { base: quote, quote: base, date: { lte: targetDate } },
    orderBy: { date: "desc" },
  })
  if (inverse && Number(inverse.rate) > 0) {
    return {
      rate: 1 / Number(inverse.rate),
      source: inverse.source,
      date: inverse.date.toISOString().slice(0, 10),
    }
  }
  return null
}

export async function setExchangeRate(
  ctx: ServiceContext,
  raw: z.input<typeof exchangeRateInputSchema>
) {
  if (ctx.role === "VIEWER") {
    throw new AppError("FORBIDDEN", 403, "Viewers cannot edit exchange rates.")
  }
  const parsed = exchangeRateInputSchema.safeParse(raw)
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", 400, "Invalid exchange rate input.")
  }
  const date = new Date(`${parsed.data.date}T00:00:00.000Z`)
  const row = await getDb().exchangeRate.upsert({
    where: {
      base_quote_date: {
        base: parsed.data.base,
        quote: parsed.data.quote,
        date,
      },
    },
    create: {
      base: parsed.data.base,
      quote: parsed.data.quote,
      date,
      rate: parsed.data.rate,
      source: parsed.data.source,
    },
    update: {
      rate: parsed.data.rate,
      source: parsed.data.source,
    },
  })
  return {
    id: row.id,
    base: row.base,
    quote: row.quote,
    date: row.date.toISOString().slice(0, 10),
    rate: Number(row.rate),
    source: row.source,
  }
}

export async function listExchangeRates(limit = 50) {
  const rows = await getDb().exchangeRate.findMany({
    orderBy: [{ date: "desc" }, { base: "asc" }],
    take: limit,
  })
  return rows.map((row) => ({
    id: row.id,
    base: row.base,
    quote: row.quote,
    date: row.date.toISOString().slice(0, 10),
    rate: Number(row.rate),
    source: row.source,
  }))
}

export function convertMinorAmount(amountMinor: number, rate: number): number {
  return Math.round(amountMinor * rate)
}

export async function captureNetWorthSnapshot(
  ctx: ServiceContext,
  dateStr: string
) {
  const workspace = await getDb().workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true },
  })
  if (!workspace) {
    throw new AppError("NOT_FOUND", 404, "Workspace not found.")
  }
  const accounts = await getDb().financialAccount.findMany({
    where: { workspaceId: ctx.workspaceId, archivedAt: null },
    select: { id: true, type: true, openingBalance: true },
  })
  const txSums = await getDb().transaction.groupBy({
    by: ["accountId"],
    where: {
      workspaceId: ctx.workspaceId,
      deletedAt: null,
      status: "POSTED",
      date: { lte: new Date(`${dateStr}T00:00:00.000Z`) },
    },
    _sum: { homeAmount: true },
  })
  const sumMap = new Map(
    txSums.map((row) => [
      row.accountId,
      Number(row._sum.homeAmount ?? BigInt(0)),
    ])
  )
  let assets = BigInt(0)
  let liabilities = BigInt(0)
  for (const acc of accounts) {
    const bal = BigInt(Number(acc.openingBalance) + (sumMap.get(acc.id) ?? 0))
    if (acc.type === "CREDIT_CARD" || acc.type === "LOAN") {
      liabilities += bal < BigInt(0) ? -bal : bal
    } else {
      assets += bal
    }
  }
  const netWorth = assets - liabilities
  const date = new Date(`${dateStr}T00:00:00.000Z`)
  const row = await getDb().netWorthSnapshot.upsert({
    where: { workspaceId_date: { workspaceId: ctx.workspaceId, date } },
    create: {
      workspaceId: ctx.workspaceId,
      date,
      currency: workspace.homeCurrency,
      assets,
      liabilities,
      netWorth,
    },
    update: {
      currency: workspace.homeCurrency,
      assets,
      liabilities,
      netWorth,
    },
  })
  return {
    date: dateStr,
    currency: row.currency,
    assets: Number(row.assets),
    liabilities: Number(row.liabilities),
    netWorth: Number(row.netWorth),
  }
}
