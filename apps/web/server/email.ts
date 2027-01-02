import { createHmac, timingSafeEqual } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { Resend } from "resend"

import { getDb } from "./db"
import { getEnv } from "./env"
import { logger } from "./logger"

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text: string
}

export interface EmailResult {
  id: string | null
  skipped: boolean
  transport: "resend" | "outbox" | "suppressed"
}

export class EmailNotConfiguredError extends Error {
  constructor() {
    super(
      "RESEND_API_KEY is not configured. Add it at the repository root before sending production email."
    )
    this.name = "EmailNotConfiguredError"
  }
}

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "EmailDeliveryError"
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function emailShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;background:#f4f4f5;color:#18181b;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;padding:32px 20px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#ffffff;border:1px solid #d4d4d8;">
        <tr>
          <td style="padding:28px 28px 20px;border-bottom:2px solid #18181b;">
            <div style="font-size:24px;line-height:1;color:#18181b;">budgex<span style="color:#7c3aed;">.</span></div>
            <div style="margin-top:8px;font-size:10px;letter-spacing:2px;color:#71717a;text-transform:uppercase;">Personal ledger</div>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-size:15px;line-height:1.6;">
            ${body}
          </td>
        </tr>
        <tr>
          <td style="padding:18px 28px;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a;">
            If you did not request this message, you can ignore it.
          </td>
        </tr>
      </table>
    </div>
  </body>
</html>`
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 18px;background:#7c3aed;color:#faf5ff;text-decoration:none;font-weight:bold;border:1px solid #18181b;">${escapeHtml(label)}</a>`
}

export function renderVerificationEmail(
  name: string,
  url: string
): EmailMessage {
  const safeName = name.trim() || "there"
  return {
    to: "",
    subject: "Verify your Budgex email",
    text: `Hi ${safeName},\n\nConfirm your email address to finish setting up Budgex:\n${url}\n\nThis link expires in one hour.`,
    html: emailShell(
      "Verify your email",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(safeName)},</p>
       <p style="margin:0 0 22px;">Confirm your email address to finish setting up your personal ledger.</p>
       <p style="margin:0 0 22px;">${button(url, "Verify email")}</p>
       <p style="margin:0 0 8px;font-size:13px;color:#71717a;">Or paste this link into your browser:</p>
       <p style="margin:0;font-size:12px;word-break:break-all;color:#52525b;">${escapeHtml(url)}</p>
       <p style="margin:18px 0 0;font-size:13px;color:#71717a;">This link expires in one hour.</p>`
    ),
  }
}

export function renderPasswordResetEmail(
  name: string,
  url: string
): EmailMessage {
  const safeName = name.trim() || "there"
  return {
    to: "",
    subject: "Reset your Budgex password",
    text: `Hi ${safeName},\n\nReset your Budgex password with this link:\n${url}\n\nThis link expires in one hour. If you did not ask for this, ignore this email.`,
    html: emailShell(
      "Reset your password",
      `<p style="margin:0 0 14px;">Hi ${escapeHtml(safeName)},</p>
       <p style="margin:0 0 22px;">Use the button below to choose a new password for your Budgex account.</p>
       <p style="margin:0 0 22px;">${button(url, "Reset password")}</p>
       <p style="margin:0 0 8px;font-size:13px;color:#71717a;">Or paste this link into your browser:</p>
       <p style="margin:0;font-size:12px;word-break:break-all;color:#52525b;">${escapeHtml(url)}</p>
       <p style="margin:18px 0 0;font-size:13px;color:#71717a;">This link expires in one hour. If you did not ask for this, ignore this email.</p>`
    ),
  }
}

async function writeToOutbox(message: EmailMessage): Promise<string> {
  const env = getEnv()
  const directory = resolve(
    /* turbopackIgnore: true */
    process.cwd(),
    env.EMAIL_OUTBOX_DIR ?? ".mail"
  )
  await mkdir(directory, { recursive: true })
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const file = resolve(/* turbopackIgnore: true */ directory, `${id}.json`)
  await writeFile(
    file,
    JSON.stringify(
      {
        id,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        createdAt: new Date().toISOString(),
      },
      null,
      2
    ),
    "utf8"
  )
  return id
}

/**
 * Sends one transactional email. Production requires Resend; development and
 * tests write the same message to a local outbox instead.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const env = getEnv()
  const to = normalizeEmail(message.to)
  const outbound: EmailMessage = { ...message, to }

  const suppressed = await getDb().emailSuppression.findUnique({
    where: { email: to },
  })
  if (suppressed) {
    logger.info("Skipped email to suppressed address", {
      reason: suppressed.reason,
      subject: message.subject,
    })
    return { id: null, skipped: true, transport: "suppressed" }
  }

  if (env.RESEND_API_KEY) {
    const resend = new Resend(env.RESEND_API_KEY)
    const result = await resend.emails.send({
      from: env.EMAIL_FROM ?? "Budgex <onboarding@resend.dev>",
      to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    })
    if (result.error) {
      throw new EmailDeliveryError(
        result.error.message ?? "Email provider rejected the message."
      )
    }
    logger.info("Sent email through Resend", {
      subject: message.subject,
      emailId: result.data?.id,
    })
    return {
      id: result.data?.id ?? null,
      skipped: false,
      transport: "resend",
    }
  }

  if (env.NODE_ENV === "production" && !env.EMAIL_OUTBOX_DIR) {
    throw new EmailNotConfiguredError()
  }

  const id = await writeToOutbox(outbound)
  logger.info("Wrote development email to outbox", {
    emailId: id,
    subject: message.subject,
  })
  return { id, skipped: false, transport: "outbox" }
}

export async function sendVerificationEmail(input: {
  to: string
  name: string
  url: string
}): Promise<EmailResult> {
  const message = renderVerificationEmail(input.name, input.url)
  return sendEmail({ ...message, to: input.to })
}

export async function sendPasswordResetEmail(input: {
  to: string
  name: string
  url: string
}): Promise<EmailResult> {
  const message = renderPasswordResetEmail(input.name, input.url)
  return sendEmail({ ...message, to: input.to })
}

export interface ResendWebhookEvent {
  type?: string
  data?: {
    email_id?: string
    to?: string | string[]
    from?: string
    subject?: string
  }
}

export function verifyResendWebhook(input: {
  payload: string
  headers: Headers
  secret: string
  toleranceSeconds?: number
  now?: number
}): boolean {
  const id =
    input.headers.get("svix-id") ?? input.headers.get("webhook-id") ?? ""
  const timestamp =
    input.headers.get("svix-timestamp") ??
    input.headers.get("webhook-timestamp") ??
    ""
  const signature =
    input.headers.get("svix-signature") ??
    input.headers.get("webhook-signature") ??
    ""
  if (!id || !timestamp || !signature || !input.secret) return false

  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds)) return false
  const now = input.now ?? Date.now()
  const tolerance = input.toleranceSeconds ?? 300
  if (Math.abs(now / 1000 - seconds) > tolerance) return false

  const secret = input.secret.startsWith("whsec_")
    ? input.secret.slice("whsec_".length)
    : input.secret
  let key: Buffer
  try {
    key = Buffer.from(secret, "base64")
  } catch {
    return false
  }
  if (key.length === 0) return false

  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${input.payload}`)
    .digest("base64")
  const expectedBuffer = Buffer.from(expected)

  return signature.split(" ").some((candidate) => {
    const [version, digest] = candidate.split(",")
    if (version !== "v1" || !digest) return false
    const actual = Buffer.from(digest)
    return (
      actual.length === expectedBuffer.length &&
      timingSafeEqual(actual, expectedBuffer)
    )
  })
}

export async function applyResendWebhookEvent(
  event: ResendWebhookEvent
): Promise<{ handled: boolean; suppressed: number }> {
  if (event.type !== "email.bounced" && event.type !== "email.complained") {
    return { handled: event.type?.startsWith("email.") ?? false, suppressed: 0 }
  }

  const rawRecipients = event.data?.to
  const recipients = Array.isArray(rawRecipients)
    ? rawRecipients
    : rawRecipients
      ? [rawRecipients]
      : []
  const reason = event.type === "email.bounced" ? "bounced" : "complained"

  let suppressed = 0
  for (const recipient of recipients) {
    const email = normalizeEmail(recipient)
    if (!email) continue
    await getDb().emailSuppression.upsert({
      where: { email },
      create: { email, reason },
      update: { reason },
    })
    suppressed += 1
  }

  return { handled: true, suppressed }
}
