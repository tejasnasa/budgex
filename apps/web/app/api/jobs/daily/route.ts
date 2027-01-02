import { timingSafeEqual } from "node:crypto"

import { getEnv } from "@/server/env"
import { runDailyJob } from "@/server/jobs/daily"

function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const expected = getEnv().DAILY_JOB_SECRET
  if (!expected) {
    return Response.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Daily job secret is not configured.",
        },
      },
      { status: 403 }
    )
  }

  const headerSecret = request.headers.get("x-job-secret")
  const bearer = request.headers.get("authorization")
  const token =
    headerSecret ?? (bearer?.startsWith("Bearer ") ? bearer.slice(7) : null)

  if (!secretMatches(token, expected)) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid job secret." } },
      { status: 401 }
    )
  }

  const result = await runDailyJob()
  return Response.json(result)
}

// Vercel Cron invokes scheduled paths with GET.
export const GET = POST
