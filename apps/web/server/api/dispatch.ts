import { getActiveContext } from "@/server/context"
import {
  AppError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  errorBody,
  toErrorResponse,
} from "@/server/errors"
import { reportError } from "@/server/error-reporter"

import { assertSameOrigin, enforceUserRateLimit } from "./security"
import { API_ROUTES, type ApiRoute } from "./routes"

interface Match {
  route: ApiRoute<unknown>
  params: Record<string, string>
}

function matchRoute(method: string, segments: string[]): Match | undefined {
  for (const route of API_ROUTES) {
    if (route.method !== method) continue
    const pattern = route.path.split("/").filter(Boolean)
    if (pattern.length !== segments.length) continue

    const params: Record<string, string> = {}
    let matched = true
    for (let index = 0; index < pattern.length; index += 1) {
      const part = pattern[index]!
      const value = segments[index]!
      if (part.startsWith(":")) {
        params[part.slice(1)] = decodeURIComponent(value)
      } else if (part !== value) {
        matched = false
        break
      }
    }
    if (matched) return { route, params }
  }
  return undefined
}

async function readBody(
  request: Request,
  route: ApiRoute<unknown>
): Promise<unknown> {
  if (!route.body) return undefined

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    throw new ValidationError({ form: "Send a valid JSON body." })
  }

  const parsed = route.body.safeParse(raw)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form"
      fields[key] ??= issue.message
    }
    throw new ValidationError(fields)
  }
  return parsed.data
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") {
    if (
      value > BigInt(Number.MAX_SAFE_INTEGER) ||
      value < BigInt(Number.MIN_SAFE_INTEGER)
    ) {
      throw new ValidationError({ amount: "Amount is out of safe range." })
    }
    return Number(value)
  }
  return value
}

function jsonResponse(data: unknown, status: number): Response {
  const body = data === undefined ? "" : JSON.stringify(data, jsonReplacer)
  return new Response(body || null, {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

function errorResponse(error: unknown, route?: ApiRoute<unknown>): Response {
  if (!(error instanceof AppError)) {
    reportError(error, {
      route: route ? `${route.method} ${route.path}` : undefined,
    })
  }
  const { status, body } = toErrorResponse(error)
  return Response.json(body, { status })
}

export async function dispatchApiRequest(
  request: Request,
  segments: string[]
): Promise<Response> {
  const match = matchRoute(request.method, segments)
  if (!match) {
    return errorResponse(new NotFoundError("Endpoint not found."))
  }

  try {
    assertSameOrigin(request)
    const active = await getActiveContext(request.headers)
    if (!active) throw new UnauthorizedError()
    if (request.method !== "GET" && request.method !== "HEAD") {
      enforceUserRateLimit(active.ctx.userId, "api-mutations", {
        limit: 300,
        windowMs: 60_000,
      })
    }

    const body = await readBody(request, match.route)
    const result = await match.route.handler({
      request,
      ctx: active.ctx,
      params: match.params,
      body,
    })
    return jsonResponse(result, match.route.status ?? 200)
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json(errorBody(error), { status: error.status })
    }
    return errorResponse(error, match.route)
  }
}
