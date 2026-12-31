import { getActiveContext } from "@/server/context"
import { toErrorResponse } from "@/server/errors"
import {
  deleteAttachment,
  readAttachmentForDownload,
} from "@/server/services/attachments"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const active = await getActiveContext(request.headers)
  if (!active) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 }
    )
  }
  const { id } = await context.params
  const token = new URL(request.url).searchParams.get("token") ?? ""
  try {
    const file = await readAttachmentForDownload(active.ctx, id, token)
    return new Response(Buffer.from(file.bytes), {
      status: 200,
      headers: {
        "content-type": file.mimeType,
        "content-disposition": `inline; filename="${file.fileName}"`,
        "x-content-type-options": "nosniff",
        "cache-control": "private, max-age=60",
      },
    })
  } catch (error) {
    const err = toErrorResponse(error)
    return Response.json(err.body, { status: err.status })
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const active = await getActiveContext(request.headers)
  if (!active) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 }
    )
  }
  const { id } = await context.params
  try {
    const result = await deleteAttachment(active.ctx, id)
    return Response.json(result)
  } catch (error) {
    const err = toErrorResponse(error)
    return Response.json(err.body, { status: err.status })
  }
}
