import { createHmac } from "node:crypto"

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { POST as resendWebhook } from "@/app/api/webhooks/resend/route"
import { getDb } from "@/server/db"
import {
  EmailNotConfiguredError,
  applyResendWebhookEvent,
  renderPasswordResetEmail,
  renderVerificationEmail,
  sendEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  verifyResendWebhook,
} from "@/server/email"
import { resetEnvCache } from "@/server/env"

import { setupTestDatabase, type TestDatabase } from "./helpers/database"

let db: TestDatabase
const originalWebhookSecret = process.env.RESEND_WEBHOOK_SECRET
const originalNodeEnv = process.env.NODE_ENV

beforeAll(async () => {
  db = await setupTestDatabase()
})

afterAll(async () => {
  if (originalWebhookSecret === undefined) {
    delete process.env.RESEND_WEBHOOK_SECRET
  } else {
    process.env.RESEND_WEBHOOK_SECRET = originalWebhookSecret
  }
  setNodeEnv(originalNodeEnv)
  resetEnvCache()
  await db?.cleanup()
})

beforeEach(async () => {
  await db.clearOutbox()
  process.env.RESEND_WEBHOOK_SECRET = originalWebhookSecret
  setNodeEnv("test")
  resetEnvCache()
})

function setNodeEnv(value: string | undefined) {
  ;(process.env as Record<string, string | undefined>).NODE_ENV = value
}

function sign(input: {
  payload: string
  id: string
  timestamp: string
  secret: string
}): string {
  const key = Buffer.from(input.secret.replace(/^whsec_/, ""), "base64")
  return createHmac("sha256", key)
    .update(`${input.id}.${input.timestamp}.${input.payload}`)
    .digest("base64")
}

describe("transactional email", () => {
  it("renders escaped verification and reset messages", () => {
    const verification = renderVerificationEmail(
      "<script>alert(1)</script>",
      "https://budgex.test/verify?token=abc"
    )
    expect(verification.subject).toBe("Verify your Budgex email")
    expect(verification.html).not.toContain("<script>")
    expect(verification.html).toContain("&lt;script&gt;")
    expect(verification.html).toContain("https://budgex.test/verify?token=abc")
    expect(verification.text).toContain("https://budgex.test/verify?token=abc")

    const reset = renderPasswordResetEmail("", "https://budgex.test/reset")
    expect(reset.subject).toBe("Reset your Budgex password")
    expect(reset.text).toContain("Hi there")
    expect(reset.html).toContain("https://budgex.test/reset")
  })

  it("writes development emails to the outbox and normalizes recipients", async () => {
    const result = await sendEmail({
      to: "  Person@Example.COM ",
      subject: "Hello",
      html: "<p>Hello</p>",
      text: "Hello",
    })
    expect(result.transport).toBe("outbox")
    expect(result.skipped).toBe(false)
    expect(result.id).toBeTruthy()

    const messages = await db.readOutbox()
    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatchObject({
      to: "person@example.com",
      subject: "Hello",
      text: "Hello",
    })

    await sendVerificationEmail({
      to: "verify@example.com",
      name: "Verify",
      url: "https://budgex.test/verify",
    })
    await sendPasswordResetEmail({
      to: "reset@example.com",
      name: "Reset",
      url: "https://budgex.test/reset",
    })
    const all = await db.readOutbox()
    expect(all.map((message) => message.subject)).toEqual([
      "Hello",
      "Verify your Budgex email",
      "Reset your Budgex password",
    ])
  })

  it("refuses to send production email without Resend configured", async () => {
    const previousResendKey = process.env.RESEND_API_KEY
    const previousOutboxDir = process.env.EMAIL_OUTBOX_DIR
    delete process.env.RESEND_API_KEY
    delete process.env.EMAIL_OUTBOX_DIR
    setNodeEnv("production")
    resetEnvCache()
    try {
      await expect(
        sendEmail({
          to: "person@example.com",
          subject: "No transport",
          html: "<p>No transport</p>",
          text: "No transport",
        })
      ).rejects.toBeInstanceOf(EmailNotConfiguredError)
    } finally {
      if (previousResendKey !== undefined) {
        process.env.RESEND_API_KEY = previousResendKey
      }
      if (previousOutboxDir !== undefined) {
        process.env.EMAIL_OUTBOX_DIR = previousOutboxDir
      }
      setNodeEnv(originalNodeEnv)
      resetEnvCache()
    }
  })
})

describe("Resend webhook handling", () => {
  const secret = `whsec_${Buffer.from("test-webhook-secret").toString("base64")}`
  const payload = JSON.stringify({
    type: "email.bounced",
    data: { to: ["Bounced@Example.com"] },
  })

  it("verifies signatures, timestamps and malformed headers", () => {
    const id = "msg_123"
    const timestamp = String(Math.floor(Date.now() / 1000))
    const signature = sign({ payload, id, timestamp, secret })
    const headers = new Headers({
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": `v1,invalid v1,${signature}`,
    })

    expect(
      verifyResendWebhook({
        payload,
        headers,
        secret,
        now: Number(timestamp) * 1000,
      })
    ).toBe(true)
    expect(
      verifyResendWebhook({
        payload,
        headers,
        secret: "whsec_",
        now: Number(timestamp) * 1000,
      })
    ).toBe(false)
    expect(
      verifyResendWebhook({
        payload,
        headers,
        secret,
        now: (Number(timestamp) + 1000) * 1000,
      })
    ).toBe(false)
    expect(
      verifyResendWebhook({
        payload: `${payload} `,
        headers,
        secret,
        now: Number(timestamp) * 1000,
      })
    ).toBe(false)
    expect(
      verifyResendWebhook({
        payload,
        headers: new Headers({ "svix-id": id }),
        secret,
      })
    ).toBe(false)
    expect(
      verifyResendWebhook({
        payload,
        headers: new Headers({
          "svix-id": id,
          "svix-timestamp": "not-a-number",
          "svix-signature": `v1,${signature}`,
        }),
        secret,
      })
    ).toBe(false)
  })

  it("records bounces and complaints as suppressions and skips future email", async () => {
    const delivered = await applyResendWebhookEvent({
      type: "email.delivered",
      data: { to: ["ok@example.com"] },
    })
    expect(delivered).toEqual({ handled: true, suppressed: 0 })

    const unknown = await applyResendWebhookEvent({ type: "contact.created" })
    expect(unknown).toEqual({ handled: false, suppressed: 0 })

    const bounced = await applyResendWebhookEvent({
      type: "email.bounced",
      data: { to: ["Bounced@Example.com", ""] },
    })
    expect(bounced).toEqual({ handled: true, suppressed: 1 })

    const complaint = await applyResendWebhookEvent({
      type: "email.complained",
      data: { to: "bounced@example.com" },
    })
    expect(complaint).toEqual({ handled: true, suppressed: 1 })
    const suppression = await getDb().emailSuppression.findUniqueOrThrow({
      where: { email: "bounced@example.com" },
    })
    expect(suppression.reason).toBe("complained")

    const skipped = await sendEmail({
      to: "BOUNCED@example.com",
      subject: "Should not send",
      html: "<p>Blocked</p>",
      text: "Blocked",
    })
    expect(skipped).toEqual({
      id: null,
      skipped: true,
      transport: "suppressed",
    })
    expect(await db.readOutbox()).toHaveLength(0)
  })

  it("verifies the webhook route and stores bounces", async () => {
    process.env.RESEND_WEBHOOK_SECRET = secret
    resetEnvCache()
    const id = "msg_route"
    const timestamp = String(Math.floor(Date.now() / 1000))
    const signature = sign({ payload, id, timestamp, secret })
    const response = await resendWebhook(
      new Request("http://localhost:3000/api/webhooks/resend", {
        method: "POST",
        headers: {
          "svix-id": id,
          "svix-timestamp": timestamp,
          "svix-signature": `v1,${signature}`,
        },
        body: payload,
      })
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      received: true,
      handled: true,
      suppressed: 1,
    })

    const invalid = await resendWebhook(
      new Request("http://localhost:3000/api/webhooks/resend", {
        method: "POST",
        headers: {
          "svix-id": id,
          "svix-timestamp": timestamp,
          "svix-signature": "v1,bad",
        },
        body: payload,
      })
    )
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({
      error: { code: "INVALID_SIGNATURE" },
    })

    const badJsonId = "msg_bad_json"
    const badJsonPayload = "{not-json"
    const badJsonSignature = sign({
      payload: badJsonPayload,
      id: badJsonId,
      timestamp,
      secret,
    })
    const badJson = await resendWebhook(
      new Request("http://localhost:3000/api/webhooks/resend", {
        method: "POST",
        headers: {
          "svix-id": badJsonId,
          "svix-timestamp": timestamp,
          "svix-signature": `v1,${badJsonSignature}`,
        },
        body: badJsonPayload,
      })
    )
    expect(badJson.status).toBe(400)

    delete process.env.RESEND_WEBHOOK_SECRET
    resetEnvCache()
    const missingSecret = await resendWebhook(
      new Request("http://localhost:3000/api/webhooks/resend", {
        method: "POST",
        body: payload,
      })
    )
    expect(missingSecret.status).toBe(503)
  })
})
