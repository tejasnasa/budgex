import { getEnv } from "@/server/env"
import {
  applyResendWebhookEvent,
  verifyResendWebhook,
  type ResendWebhookEvent,
} from "@/server/email"
import { reportError } from "@/server/error-reporter"

export async function POST(request: Request) {
  const secret = getEnv().RESEND_WEBHOOK_SECRET
  if (!secret) {
    return Response.json(
      {
        error: {
          code: "NOT_CONFIGURED",
          message: "RESEND_WEBHOOK_SECRET is not configured.",
        },
      },
      { status: 503 }
    )
  }

  const payload = await request.text()
  const valid = verifyResendWebhook({
    payload,
    headers: request.headers,
    secret,
  })
  if (!valid) {
    return Response.json(
      {
        error: {
          code: "INVALID_SIGNATURE",
          message: "Webhook signature could not be verified.",
        },
      },
      { status: 400 }
    )
  }

  let event: ResendWebhookEvent
  try {
    event = JSON.parse(payload) as ResendWebhookEvent
  } catch {
    return Response.json(
      {
        error: {
          code: "BAD_REQUEST",
          message: "Send a valid JSON event.",
        },
      },
      { status: 400 }
    )
  }

  try {
    const result = await applyResendWebhookEvent(event)
    return Response.json({ received: true, ...result })
  } catch (error) {
    reportError(error, { webhook: "resend", eventType: event.type })
    return Response.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Could not process the webhook.",
        },
      },
      { status: 500 }
    )
  }
}
