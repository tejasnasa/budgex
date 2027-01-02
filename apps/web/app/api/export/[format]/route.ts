import { getActiveContext } from "@/server/context"
import {
  exportTransactionsCsv,
  exportWorkspaceJson,
} from "@/server/services/exports"

export async function GET(
  request: Request,
  context: { params: Promise<{ format: string }> }
) {
  const active = await getActiveContext(request.headers)
  if (!active) {
    return new Response(
      JSON.stringify({
        error: { code: "UNAUTHORIZED", message: "Sign in required." },
      }),
      {
        status: 401,
        headers: { "content-type": "application/json" },
      }
    )
  }

  const { format } = await context.params
  if (format === "csv") {
    const csv = await exportTransactionsCsv(active.ctx)
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="budgex-transactions.csv"',
      },
    })
  }
  if (format === "json") {
    const json = await exportWorkspaceJson(active.ctx)
    return new Response(json, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="budgex-backup.json"',
      },
    })
  }

  return new Response(
    JSON.stringify({
      error: { code: "NOT_FOUND", message: "Unsupported export format." },
    }),
    {
      status: 404,
      headers: { "content-type": "application/json" },
    }
  )
}
