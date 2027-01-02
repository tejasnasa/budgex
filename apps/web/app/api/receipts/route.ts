import { getActiveContext } from "@/server/context"
import { toErrorResponse } from "@/server/errors"
import { assertSameOrigin, enforceUserRateLimit } from "@/server/api/security"
import {
  listAttachmentsForTransaction,
  MAX_ATTACHMENT_BYTES,
  uploadAttachment,
} from "@/server/services/attachments"

export async function GET(request: Request) {
  const active = await getActiveContext(request.headers)
  if (!active) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 }
    )
  }
  const transactionId = new URL(request.url).searchParams.get("transactionId")
  if (!transactionId) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "transactionId is required." } },
      { status: 400 }
    )
  }
  try {
    const items = await listAttachmentsForTransaction(active.ctx, transactionId)
    return Response.json({ items })
  } catch (error) {
    const err = toErrorResponse(error)
    return Response.json(err.body, { status: err.status })
  }
}

export async function POST(request: Request) {
  const active = await getActiveContext(request.headers)
  if (!active) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 }
    )
  }
  try {
    assertSameOrigin(request)
    enforceUserRateLimit(active.ctx.userId, "receipts-upload", {
      limit: 30,
      windowMs: 60_000,
    })
    const formData = await request.formData()
    const transactionId = formData.get("transactionId")
    const file = formData.get("file")
    if (typeof transactionId !== "string" || !(file instanceof File)) {
      return Response.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "transactionId and file are required.",
          },
        },
        { status: 400 }
      )
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return Response.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "File exceeds the 5 MB limit.",
          },
        },
        { status: 400 }
      )
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    const item = await uploadAttachment(active.ctx, {
      transactionId,
      fileName: file.name,
      mimeType: file.type,
      bytes,
    })
    return Response.json(item, { status: 201 })
  } catch (error) {
    const err = toErrorResponse(error)
    return Response.json(err.body, { status: err.status })
  }
}
