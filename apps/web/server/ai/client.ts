import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { getEnv } from "@/server/env"
import { redactPiiForAi } from "./safeguards"

const DAILY_USER_AI_LIMIT = 50

let consecutiveFailures = 0
let circuitOpenUntil = 0

export function resetAiCircuitBreaker(): void {
  consecutiveFailures = 0
  circuitOpenUntil = 0
}

export function isAiConfigured(): boolean {
  const key = getEnv().DEEPSEEK_API_KEY
  return Boolean(key && key.trim().length > 0)
}

export interface AiJsonResult<T> {
  ok: true
  data: T
  inputTokens: number
  outputTokens: number
}

export interface AiErrorResult {
  ok: false
  reason:
    | "DISABLED"
    | "NOT_CONFIGURED"
    | "LIMIT_REACHED"
    | "CIRCUIT_OPEN"
    | "REQUEST_FAILED"
    | "INVALID_OUTPUT"
  message: string
}

export async function callDeepSeekJson<T>(
  ctx: ServiceContext,
  options: {
    feature: string
    systemPrompt: string
    userPrompt: string
    schema: z.ZodType<T>
    timeoutMs?: number
  }
): Promise<AiJsonResult<T> | AiErrorResult> {
  const workspace = await getDb().workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { aiEnabled: true },
  })
  if (!workspace?.aiEnabled) {
    return {
      ok: false,
      reason: "DISABLED",
      message: "AI is disabled for this workspace.",
    }
  }

  const env = getEnv()
  if (!env.DEEPSEEK_API_KEY) {
    return {
      ok: false,
      reason: "NOT_CONFIGURED",
      message: "DEEPSEEK_API_KEY is not configured on the server.",
    }
  }

  if (Date.now() < circuitOpenUntil) {
    return {
      ok: false,
      reason: "CIRCUIT_OPEN",
      message: "AI is temporarily paused after repeated errors.",
    }
  }

  const startOfDay = new Date()
  startOfDay.setUTCHours(0, 0, 0, 0)
  const usedToday = await getDb().aiUsage.count({
    where: { userId: ctx.userId, createdAt: { gte: startOfDay } },
  })
  if (usedToday >= DAILY_USER_AI_LIMIT) {
    return {
      ok: false,
      reason: "LIMIT_REACHED",
      message: `Daily AI limit (${DAILY_USER_AI_LIMIT}) reached.`,
    }
  }

  const safePrompt = redactPiiForAi(options.userPrompt)
  const endpoint = `${env.DEEPSEEK_BASE_URL.replace(/\/+$/, "")}/chat/completions`

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(
      () => controller.abort(),
      options.timeoutMs ?? 12_000
    )
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL,
          response_format: { type: "json_object" },
          temperature: 0.1,
          messages: [
            { role: "system", content: options.systemPrompt },
            { role: "user", content: safePrompt },
          ],
        }),
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!response.ok) {
        consecutiveFailures += 1
        if (consecutiveFailures >= 3) {
          circuitOpenUntil = Date.now() + 60_000
        }
        return {
          ok: false,
          reason: "REQUEST_FAILED",
          message: `AI provider returned HTTP ${response.status}.`,
        }
      }

      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>
        usage?: { prompt_tokens?: number; completion_tokens?: number }
      }
      const rawContent = json.choices?.[0]?.message?.content ?? ""
      const inputTokens = json.usage?.prompt_tokens ?? 0
      const outputTokens = json.usage?.completion_tokens ?? 0

      await getDb().aiUsage.create({
        data: {
          workspaceId: ctx.workspaceId,
          userId: ctx.userId,
          feature: options.feature,
          model: env.DEEPSEEK_MODEL,
          inputTokens,
          outputTokens,
          costMicros: Math.round(inputTokens * 0.15 + outputTokens * 0.6),
        },
      })

      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(rawContent)
      } catch {
        if (attempt === 0) continue
        return {
          ok: false,
          reason: "INVALID_OUTPUT",
          message: "AI returned malformed JSON.",
        }
      }

      const validated = options.schema.safeParse(parsedJson)
      if (!validated.success) {
        if (attempt === 0) continue
        return {
          ok: false,
          reason: "INVALID_OUTPUT",
          message: "AI output failed validation.",
        }
      }

      consecutiveFailures = 0
      return { ok: true, data: validated.data, inputTokens, outputTokens }
    } catch {
      clearTimeout(timer)
      consecutiveFailures += 1
      if (consecutiveFailures >= 3) {
        circuitOpenUntil = Date.now() + 60_000
      }
      if (attempt === 0) continue
      return {
        ok: false,
        reason: "REQUEST_FAILED",
        message: "AI request failed or timed out.",
      }
    }
  }

  return { ok: false, reason: "REQUEST_FAILED", message: "AI request failed." }
}
