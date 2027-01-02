import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { getEnv } from "@/server/env"
import { AppError } from "@/server/errors"

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024 // 5 MB

const ALLOWED_TYPES: Record<string, { ext: string; magic: number[][] }> = {
  "image/jpeg": { ext: "jpg", magic: [[0xff, 0xd8, 0xff]] },
  "image/png": {
    ext: "png",
    magic: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  },
  "image/webp": { ext: "webp", magic: [[0x52, 0x49, 0x46, 0x46]] },
  "application/pdf": { ext: "pdf", magic: [[0x25, 0x50, 0x44, 0x46]] },
}

export function validateAttachmentBuffer(
  mimeType: string,
  bytes: Uint8Array
): { ok: true; ext: string } | { ok: false; reason: string } {
  const spec = ALLOWED_TYPES[mimeType]
  if (!spec) {
    return {
      ok: false,
      reason: "Only JPEG, PNG, WebP images and PDF files are allowed.",
    }
  }
  if (bytes.byteLength === 0) {
    return { ok: false, reason: "File is empty." }
  }
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
    return { ok: false, reason: "File exceeds the 5 MB limit." }
  }
  const matches = spec.magic.some((sig) =>
    sig.every((byte, index) => bytes[index] === byte)
  )
  if (!matches) {
    return {
      ok: false,
      reason: "File contents do not match the declared file type.",
    }
  }
  return { ok: true, ext: spec.ext }
}

function receiptsRoot(): string {
  const env = getEnv()
  return resolve(
    /* turbopackIgnore: true */
    env.RECEIPTS_DIR ?? join(process.cwd(), ".receipts")
  )
}

export interface StorageAdapter {
  put(key: string, data: Uint8Array): Promise<void>
  get(key: string): Promise<Uint8Array>
  remove(key: string): Promise<void>
}

const localStorageAdapter: StorageAdapter = {
  async put(key, data) {
    const dir = receiptsRoot()
    await mkdir(dir, { recursive: true })
    await writeFile(join(/* turbopackIgnore: true */ dir, key), data)
  },
  async get(key) {
    const dir = receiptsRoot()
    return await readFile(join(/* turbopackIgnore: true */ dir, key))
  },
  async remove(key) {
    const dir = receiptsRoot()
    await rm(join(/* turbopackIgnore: true */ dir, key), { force: true })
  },
}

const databaseStorageAdapter: StorageAdapter = {
  async put(key, data) {
    await getDb().storedFile.upsert({
      where: { key },
      create: { key, data: Buffer.from(data) },
      update: { data: Buffer.from(data) },
    })
  },
  async get(key) {
    const record = await getDb().storedFile.findUnique({ where: { key } })
    if (!record) {
      throw new AppError("NOT_FOUND", 404, "Receipt file not found.")
    }
    return new Uint8Array(record.data)
  },
  async remove(key) {
    await getDb().storedFile.deleteMany({ where: { key } })
  },
}

let storageOverride: StorageAdapter | null = null

function activeStorage(): StorageAdapter {
  if (storageOverride) return storageOverride
  const configured = getEnv().RECEIPTS_STORAGE
  const useDatabase =
    configured === "database" ||
    (configured === undefined && Boolean(process.env.VERCEL))
  return useDatabase ? databaseStorageAdapter : localStorageAdapter
}

export function setStorageAdapter(adapter: StorageAdapter | null): void {
  storageOverride = adapter
}

export function signAttachmentToken(
  attachmentId: string,
  workspaceId: string,
  ttlSeconds = 300
): { token: string; expiresAt: number } {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds
  const payload = `${attachmentId}.${workspaceId}.${expiresAt}`
  const secret = getEnv().SESSION_SECRET
  const sig = createHmac("sha256", secret).update(payload).digest("base64url")
  return { token: `${expiresAt}.${sig}`, expiresAt }
}

export function verifyAttachmentToken(
  attachmentId: string,
  workspaceId: string,
  token: string
): boolean {
  const parts = token.split(".")
  if (parts.length !== 2) return false
  const [expStr, sig] = parts
  if (!expStr || !sig) return false
  const expiresAt = Number(expStr)
  if (
    !Number.isFinite(expiresAt) ||
    expiresAt < Math.floor(Date.now() / 1000)
  ) {
    return false
  }
  const payload = `${attachmentId}.${workspaceId}.${expiresAt}`
  const expected = createHmac("sha256", getEnv().SESSION_SECRET)
    .update(payload)
    .digest("base64url")
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function uploadAttachment(
  ctx: ServiceContext,
  input: {
    transactionId: string
    fileName: string
    mimeType: string
    bytes: Uint8Array
  }
) {
  if (ctx.role === "VIEWER") {
    throw new AppError("FORBIDDEN", 403, "Viewers cannot upload receipts.")
  }
  const check = validateAttachmentBuffer(input.mimeType, input.bytes)
  if (!check.ok) {
    throw new AppError("VALIDATION_ERROR", 400, check.reason)
  }
  const tx = await getDb().transaction.findFirst({
    where: {
      id: input.transactionId,
      workspaceId: ctx.workspaceId,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (!tx) {
    throw new AppError("NOT_FOUND", 404, "Transaction not found.")
  }

  const safeName = input.fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120)
  const storageKey = `${ctx.workspaceId}-${randomUUID()}.${check.ext}`
  await activeStorage().put(storageKey, input.bytes)

  const record = await getDb().attachment.create({
    data: {
      workspaceId: ctx.workspaceId,
      transactionId: input.transactionId,
      fileName: safeName || `receipt.${check.ext}`,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      storageKey,
    },
  })

  const { token, expiresAt } = signAttachmentToken(record.id, ctx.workspaceId)
  return {
    id: record.id,
    transactionId: record.transactionId,
    fileName: record.fileName,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt.toISOString(),
    downloadUrl: `/api/receipts/${record.id}?token=${encodeURIComponent(token)}`,
    expiresAt,
  }
}

export async function listAttachmentsForTransaction(
  ctx: ServiceContext,
  transactionId: string
) {
  const rows = await getDb().attachment.findMany({
    where: { workspaceId: ctx.workspaceId, transactionId },
    orderBy: { createdAt: "desc" },
  })
  return rows.map((record) => {
    const { token, expiresAt } = signAttachmentToken(record.id, ctx.workspaceId)
    return {
      id: record.id,
      transactionId: record.transactionId,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      createdAt: record.createdAt.toISOString(),
      downloadUrl: `/api/receipts/${record.id}?token=${encodeURIComponent(token)}`,
      expiresAt,
    }
  })
}

export async function readAttachmentForDownload(
  ctx: ServiceContext,
  attachmentId: string,
  token: string
) {
  const record = await getDb().attachment.findFirst({
    where: { id: attachmentId, workspaceId: ctx.workspaceId },
  })
  if (!record) {
    throw new AppError("NOT_FOUND", 404, "Receipt not found.")
  }
  if (!verifyAttachmentToken(record.id, ctx.workspaceId, token)) {
    throw new AppError("FORBIDDEN", 403, "Receipt link is invalid or expired.")
  }
  const bytes = await activeStorage().get(record.storageKey)
  return {
    fileName: record.fileName,
    mimeType: record.mimeType,
    bytes,
  }
}

export async function removeStoredFiles(storageKeys: string[]): Promise<void> {
  await Promise.all(storageKeys.map((key) => activeStorage().remove(key)))
}

export async function deleteAttachment(
  ctx: ServiceContext,
  attachmentId: string
) {
  if (ctx.role === "VIEWER") {
    throw new AppError("FORBIDDEN", 403, "Viewers cannot delete receipts.")
  }
  const record = await getDb().attachment.findFirst({
    where: { id: attachmentId, workspaceId: ctx.workspaceId },
  })
  if (!record) {
    throw new AppError("NOT_FOUND", 404, "Receipt not found.")
  }
  await getDb().attachment.delete({ where: { id: record.id } })
  await activeStorage().remove(record.storageKey)
  return { ok: true }
}
